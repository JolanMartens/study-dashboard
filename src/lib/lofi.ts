/**
 * Live lofi radio. Streams real internet radio stations, so it's never the same loop twice.
 *
 * Stations come from Radio Browser (radio-browser.info), a free, open directory of public
 * radio streams that radio apps use. We ask it for HTTPS stations tagged "lofi" that passed
 * its last health check, and keep a short built-in list in case the directory can't be reached.
 *
 * One shared <audio> element lives here (not in the widget), so the music keeps playing while
 * you move between pages, and every lofi widget controls the same player.
 */

export interface LofiStation {
  id: string;
  name: string;
  url: string;
  favicon?: string;
  country?: string;
}

export interface LofiState {
  playing: boolean;
  /** True between pressing play and the stream actually starting. */
  loading: boolean;
  error: string | null;
  volume: number; // 0..1
  stations: LofiStation[];
  stationId: string | null;
}

/** Used when the directory can't be reached. Broken ones are skipped automatically. */
const FALLBACK: LofiStation[] = [
  { id: "fb-lautfm-lofi", name: "laut.fm lofi", url: "https://stream.laut.fm/lofi" },
  { id: "fb-iloveradio-chill", name: "I Love Chillhop", url: "https://streams.ilovemusic.de/iloveradio17.mp3" },
  { id: "fb-lautfm-chillhop", name: "laut.fm chillhop", url: "https://stream.laut.fm/chillhop" },
];

// Radio Browser runs several identical mirrors; try them in turn.
const MIRRORS = [
  "https://de1.api.radio-browser.info",
  "https://de2.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
];

const KEY = "lofi-player";
const DEFAULT: LofiState = {
  playing: false,
  loading: false,
  error: null,
  volume: 0.6,
  stations: FALLBACK,
  stationId: null,
};

let state: LofiState = DEFAULT;
let loaded = false;
let fetched: Promise<void> | null = null;
let audio: HTMLAudioElement | null = null;
/** Stations that failed this session, so "next" and auto-skip don't land on them again. */
const broken = new Set<string>();
const listeners = new Set<() => void>();

function set(patch: Partial<LofiState>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify({ volume: state.volume, stationId: state.stationId }));
  } catch {}
  listeners.forEach((l) => l());
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved) {
      state = {
        ...state,
        volume: typeof saved.volume === "number" ? saved.volume : DEFAULT.volume,
        stationId: typeof saved.stationId === "string" ? saved.stationId : null,
      };
    }
  } catch {}
}

export function subscribeLofi(l: () => void) {
  load();
  listeners.add(l);
  fetchStations();
  return () => listeners.delete(l);
}
export function getLofi() {
  load();
  return state;
}
export const SERVER_LOFI = DEFAULT;

interface RBStation {
  stationuuid: string;
  name: string;
  url_resolved: string;
  favicon?: string;
  countrycode?: string;
  lastcheckok?: number;
  codec?: string;
}

async function fromMirror(base: string): Promise<LofiStation[]> {
  const q = new URLSearchParams({
    tag: "lofi",
    hidebroken: "true",
    is_https: "true",
    order: "clickcount",
    reverse: "true",
    limit: "40",
  });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`${base}/json/stations/search?${q}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    const list = (await res.json()) as RBStation[];
    const seen = new Set<string>();
    return list
      .filter((s) => s.lastcheckok !== 0 && s.url_resolved?.startsWith("https://"))
      .filter((s) => !s.codec || /mp3|aac|ogg|opus/i.test(s.codec))
      .filter((s) => {
        const k = s.name.trim().toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 25)
      .map((s) => ({
        id: s.stationuuid,
        name: s.name.trim(),
        url: s.url_resolved,
        favicon: s.favicon?.startsWith("https://") ? s.favicon : undefined,
        country: s.countrycode || undefined,
      }));
  } finally {
    clearTimeout(t);
  }
}

function fetchStations() {
  if (fetched || typeof window === "undefined") return;
  fetched = (async () => {
    for (const m of MIRRORS) {
      try {
        const list = await fromMirror(m);
        if (list.length) {
          // Keep the built-in ones at the end as a safety net.
          const names = new Set(list.map((s) => s.name.toLowerCase()));
          set({ stations: [...list, ...FALLBACK.filter((f) => !names.has(f.name.toLowerCase()))] });
          return;
        }
      } catch {}
    }
  })();
}

function current(): LofiStation | undefined {
  return state.stations.find((s) => s.id === state.stationId);
}

function pickRandom(exclude?: string | null) {
  const ok = state.stations.filter((s) => !broken.has(s.id) && s.id !== exclude);
  const pool = ok.length ? ok : state.stations.filter((s) => s.id !== exclude);
  // Lean toward the popular ones at the top of the list, but not always the same.
  const top = pool.slice(0, Math.max(5, Math.ceil(pool.length / 2)));
  return top[Math.floor(Math.random() * top.length)] ?? pool[0];
}

function ensureAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "none";
  audio.volume = state.volume * state.volume;
  audio.addEventListener("playing", () => set({ loading: false, error: null, playing: true }));
  audio.addEventListener("waiting", () => state.playing && set({ loading: true }));
  audio.addEventListener("error", () => {
    if (!state.playing && !state.loading) return;
    const bad = state.stationId;
    if (bad) broken.add(bad);
    const next = pickRandom(bad);
    if (next && !broken.has(next.id)) start(next);
    else set({ playing: false, loading: false, error: "No station could be reached. Try again in a moment." });
  });
  return audio;
}

/** Counts a listen in the directory, as Radio Browser asks apps to do. Fire and forget. */
function countClick(id: string) {
  if (id.startsWith("fb-")) return;
  fetch(`${MIRRORS[0]}/json/url/${encodeURIComponent(id)}`).catch(() => {});
}

function start(station: LofiStation) {
  const a = ensureAudio();
  set({ stationId: station.id, playing: true, loading: true, error: null });
  a.src = station.url;
  a.play().catch((e: unknown) => {
    // Autoplay rules: the browser wants a click first. Not a broken station.
    if (e instanceof DOMException && e.name === "NotAllowedError") set({ playing: false, loading: false });
  });
  countClick(station.id);
}

export async function playLofi() {
  load();
  // Give the directory a moment on the very first play, so we start on a live station.
  if (fetched && state.stations === FALLBACK) await Promise.race([fetched, new Promise((r) => setTimeout(r, 2500))]);
  const st = current() && !broken.has(state.stationId!) ? current()! : pickRandom();
  if (st) start(st);
}

export function pauseLofi() {
  if (audio) {
    audio.pause();
    // Drop the connection: live streams can't resume where they left off anyway.
    audio.removeAttribute("src");
    audio.load();
  }
  set({ playing: false, loading: false });
}

export function nextLofi() {
  const st = pickRandom(state.stationId);
  if (st) start(st);
}

export function playLofiStation(id: string) {
  const st = state.stations.find((s) => s.id === id);
  if (st) {
    broken.delete(id);
    start(st);
  }
}

export function setLofiVolume(v: number) {
  const vol = Math.max(0, Math.min(1, v));
  if (audio) audio.volume = vol * vol;
  set({ volume: vol });
}

export function currentLofiStation() {
  return current();
}
