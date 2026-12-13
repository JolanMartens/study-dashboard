/**
 * Spotify: see and control what you're playing, from a widget.
 *
 * Sign-in is Spotify's own (OAuth with PKCE), straight from the browser: no client secret and no server.
 * The tokens stay in this browser's localStorage, never in the database.
 *
 * Two ways to play:
 * - Remote control: Spotify plays on your phone, laptop app or speaker, and the widget shows it and
 *   controls it (Spotify Connect). Seeing what plays works for everyone; controlling needs Premium.
 * - In the browser: the Web Playback SDK turns this tab into a Spotify device (Premium only). The player
 *   lives in this module, not in a component, so it keeps playing while you switch pages.
 *
 * Like the lofi radio, every Spotify widget shares this one store.
 */

export interface SpotifyTrack {
  id: string;
  uri: string;
  name: string;
  artists: string;
  album: string;
  image?: string;
  /** Small cover, for lists. */
  thumb?: string;
  durationMs: number;
}

export interface SpotifyPlayback {
  track: SpotifyTrack | null;
  isPlaying: boolean;
  progressMs: number;
  /** When progressMs was true (Date.now()), so the bar can move on its own between updates. */
  at: number;
  shuffle: boolean;
  repeat: "off" | "context" | "track";
  device: { id: string | null; name: string; type: string; volume: number | null } | null;
}

export interface SpotifyState {
  signedIn: boolean;
  /** The Client ID the sign-in was made with. */
  clientId: string | null;
  /** null: nothing is playing anywhere (no active device). */
  playback: SpotifyPlayback | null;
  queue: SpotifyTrack[];
  loaded: boolean;
  error: string | null;
  /** Spotify answered that this needs Premium. */
  premiumNeeded: boolean;
  /** The in-browser player. */
  web: "off" | "loading" | "ready" | "error";
  webDeviceId: string | null;
}

export const SPOTIFY_CLIENT_ID = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "";
const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  // The in-browser player needs these three.
  "streaming",
  "user-read-email",
  "user-read-private",
].join(" ");
const AUTH_KEY = "spotify-auth";
const PKCE_KEY = "spotify-pkce";
const API = "https://api.spotify.com/v1";
const TOKEN_URL = "https://accounts.spotify.com/api/token";

interface Auth {
  clientId: string;
  access: string;
  refresh: string;
  /** ms timestamp. */
  expires: number;
}

/** The address Spotify sends you back to. It has to be listed, exactly, in the Spotify app's settings. */
export function spotifyRedirectUri() {
  return `${window.location.origin}/spotify-callback`;
}

// ---------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------

export const SERVER_SPOTIFY: SpotifyState = {
  signedIn: false,
  clientId: null,
  playback: null,
  queue: [],
  loaded: false,
  error: null,
  premiumNeeded: false,
  web: "off",
  webDeviceId: null,
};

let state: SpotifyState = SERVER_SPOTIFY;
let started = false;
const listeners = new Set<() => void>();

function set(patch: Partial<SpotifyState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getSpotify() {
  if (!started && typeof window !== "undefined") {
    started = true;
    const a = readAuth();
    state = { ...state, signedIn: !!a, clientId: a?.clientId ?? null };
  }
  return state;
}

export function subscribeSpotify(l: () => void) {
  listeners.add(l);
  getSpotify();
  startPolling();
  return () => {
    listeners.delete(l);
    if (!listeners.size) stopPolling();
  };
}

// ---------------------------------------------------------------------
// Sign-in (Authorization Code with PKCE)
// ---------------------------------------------------------------------

function readAuth(): Auth | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as Auth) : null;
  } catch {
    return null;
  }
}
function writeAuth(a: Auth | null) {
  try {
    if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a));
    else localStorage.removeItem(AUTH_KEY);
  } catch {}
}

function base64url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Sends you to Spotify to sign in. You come back on /spotify-callback. */
export async function connectSpotify(clientId: string) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const st = base64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem(
    PKCE_KEY,
    JSON.stringify({ verifier, clientId, state: st, back: window.location.pathname + window.location.search }),
  );
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES,
    code_challenge_method: "S256",
    code_challenge: challenge,
    redirect_uri: spotifyRedirectUri(),
    state: st,
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

/** On /spotify-callback: trade the code for tokens. Returns where to go back to. */
export async function finishSpotifySignIn(search: string): Promise<{ back: string; error?: string }> {
  const q = new URLSearchParams(search);
  let saved: { verifier: string; clientId: string; state: string; back: string } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) ?? "null");
  } catch {}
  sessionStorage.removeItem(PKCE_KEY);
  const back = saved?.back || "/";
  if (q.get("error")) return { back, error: q.get("error") === "access_denied" ? "You cancelled the sign-in." : q.get("error")! };
  const code = q.get("code");
  if (!saved || !code || q.get("state") !== saved.state) return { back, error: "The sign-in expired. Try again." };
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: spotifyRedirectUri(),
      client_id: saved.clientId,
      code_verifier: saved.verifier,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    return { back, error: data.error_description || data.error || `Spotify said no (${res.status}).` };
  }
  writeAuth({
    clientId: saved.clientId,
    access: data.access_token,
    refresh: data.refresh_token,
    expires: Date.now() + (data.expires_in ?? 3600) * 1000,
  });
  started = false;
  return { back };
}

export function disconnectSpotify() {
  try {
    webPlayer?.disconnect();
  } catch {}
  webPlayer = null;
  writeAuth(null);
  set({ ...SERVER_SPOTIFY, loaded: true });
}

let refreshing: Promise<string | null> | null = null;

async function token(force = false): Promise<string | null> {
  const a = readAuth();
  if (!a) return null;
  if (!force && a.expires - Date.now() > 60_000) return a.access;
  refreshing ??= (async () => {
    try {
      const res = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: a.refresh, client_id: a.clientId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        // The refresh token was revoked (or the app was removed): sign in again.
        if (res.status === 400 || res.status === 401) {
          writeAuth(null);
          set({ signedIn: false, clientId: null, playback: null, queue: [], error: "Spotify signed you out. Connect again." });
        }
        return null;
      }
      writeAuth({
        clientId: a.clientId,
        access: data.access_token,
        refresh: data.refresh_token ?? a.refresh,
        expires: Date.now() + (data.expires_in ?? 3600) * 1000,
      });
      return data.access_token as string;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

class SpotifyError extends Error {
  constructor(
    message: string,
    public status: number,
    public reason?: string,
  ) {
    super(message);
  }
}

async function api<T = unknown>(path: string, init: RequestInit = {}, retry = true): Promise<T | null> {
  const t = await token();
  if (!t) throw new SpotifyError("Not connected to Spotify", 401);
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${t}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (res.status === 401 && retry) {
    await token(true);
    return api<T>(path, init, false);
  }
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  let data: { error?: { message?: string; reason?: string } } | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  if (!res.ok) {
    throw new SpotifyError(data?.error?.message || `Spotify error ${res.status}`, res.status, data?.error?.reason);
  }
  return data as T;
}

// ---------------------------------------------------------------------
// Reading what plays
// ---------------------------------------------------------------------

interface ApiImage {
  url: string;
  width?: number | null;
}
interface ApiItem {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  type?: "track" | "episode";
  artists?: { name: string }[];
  album?: { name: string; images?: ApiImage[] };
  show?: { name: string; publisher?: string; images?: ApiImage[] };
  images?: ApiImage[];
}

function toTrack(it: ApiItem | null | undefined): SpotifyTrack | null {
  if (!it) return null;
  const images = it.album?.images ?? it.images ?? it.show?.images ?? [];
  // Spotify lists the biggest first.
  const sorted = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return {
    id: it.id,
    uri: it.uri,
    name: it.name,
    artists: it.artists?.map((a) => a.name).join(", ") || it.show?.publisher || it.show?.name || "",
    album: it.album?.name ?? it.show?.name ?? "",
    image: sorted[0]?.url,
    thumb: sorted[sorted.length - 1]?.url ?? sorted[0]?.url,
    durationMs: it.duration_ms,
  };
}

let timer: ReturnType<typeof setTimeout> | null = null;
let lastQueueFor: string | null = null;

async function refresh() {
  if (!readAuth()) {
    set({ signedIn: false, loaded: true });
    return;
  }
  try {
    const p = await api<{
      is_playing: boolean;
      progress_ms: number | null;
      shuffle_state: boolean;
      repeat_state: "off" | "context" | "track";
      device: { id: string | null; name: string; type: string; volume_percent: number | null } | null;
      item: ApiItem | null;
    }>("/me/player?additional_types=episode");
    const playback: SpotifyPlayback | null = p
      ? {
          track: toTrack(p.item),
          isPlaying: p.is_playing,
          progressMs: p.progress_ms ?? 0,
          at: Date.now(),
          shuffle: p.shuffle_state,
          repeat: p.repeat_state,
          device: p.device
            ? { id: p.device.id, name: p.device.name, type: p.device.type, volume: p.device.volume_percent }
            : null,
        }
      : null;
    set({ signedIn: true, playback, loaded: true, error: null });
    const id = playback?.track?.id ?? null;
    if (id !== lastQueueFor) {
      lastQueueFor = id;
      loadQueue();
    }
  } catch (e) {
    const err = e as SpotifyError;
    if (err.status === 401) set({ loaded: true });
    else if (err.status === 403)
      set({
        loaded: true,
        error:
          "Spotify didn't allow this account. Ask the person who made the Spotify app to add your email under User Management.",
      });
    else if (err.status !== 429) set({ loaded: true, error: err.message });
  }
}

async function loadQueue() {
  try {
    const q = await api<{ queue: ApiItem[] }>("/me/player/queue");
    set({ queue: (q?.queue ?? []).map(toTrack).filter((t): t is SpotifyTrack => !!t) });
  } catch {
    set({ queue: [] });
  }
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(tick, ms);
}

async function tick() {
  if (!listeners.size) return;
  if (document.visibilityState === "visible") await refresh();
  // Check often while something plays (to catch the next song), less when it's quiet.
  schedule(state.playback?.isPlaying ? 4000 : 10000);
}

const onVisible = () => {
  if (document.visibilityState === "visible" && listeners.size) schedule(0);
};

function startPolling() {
  if (typeof window === "undefined" || timer) return;
  document.addEventListener("visibilitychange", onVisible);
  schedule(0);
}

function stopPolling() {
  if (timer) clearTimeout(timer);
  timer = null;
  document.removeEventListener("visibilitychange", onVisible);
}

/** Look again soon (after a button press, Spotify needs a moment). */
function refreshSoon() {
  schedule(500);
  setTimeout(loadQueue, 900);
}

// ---------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------

async function control(fn: () => Promise<unknown>) {
  try {
    await fn();
    set({ error: null, premiumNeeded: false });
  } catch (e) {
    const err = e as SpotifyError;
    if (err.status === 403 && (err.reason === "PREMIUM_REQUIRED" || /premium/i.test(err.message)))
      set({ premiumNeeded: true });
    else if (err.status === 404 && /device/i.test(err.message))
      set({ error: "Nothing to control. Open Spotify on a device, or press Play here." });
    else set({ error: err.message });
  }
  refreshSoon();
}

function patchPlayback(patch: Partial<SpotifyPlayback>) {
  if (state.playback) set({ playback: { ...state.playback, ...patch } });
}

/** The position right now, counting time since the last update. */
export function progressNow(p: SpotifyPlayback | null) {
  if (!p) return 0;
  const ms = p.isPlaying ? p.progressMs + (Date.now() - p.at) : p.progressMs;
  return Math.min(ms, p.track?.durationMs ?? ms);
}

export function spotifyPlay() {
  // Nothing active anywhere: play in this browser.
  if (!state.playback?.device) return playInBrowser();
  patchPlayback({ isPlaying: true, at: Date.now() });
  if (webPlayer && state.playback.device.id === state.webDeviceId) return control(() => webPlayer!.resume());
  return control(() => api("/me/player/play", { method: "PUT" }));
}

export function spotifyPause() {
  patchPlayback({ isPlaying: false, progressMs: progressNow(state.playback), at: Date.now() });
  if (webPlayer && state.playback?.device?.id === state.webDeviceId) return control(() => webPlayer!.pause());
  return control(() => api("/me/player/pause", { method: "PUT" }));
}

export function spotifyNext() {
  return control(() => api("/me/player/next", { method: "POST" }));
}

export function spotifyPrevious() {
  return control(() => api("/me/player/previous", { method: "POST" }));
}

export function spotifySeek(ms: number) {
  patchPlayback({ progressMs: ms, at: Date.now() });
  return control(() => api(`/me/player/seek?position_ms=${Math.round(ms)}`, { method: "PUT" }));
}

export function spotifyShuffle(on: boolean) {
  patchPlayback({ shuffle: on });
  return control(() => api(`/me/player/shuffle?state=${on}`, { method: "PUT" }));
}

export function spotifyRepeat(mode: "off" | "context" | "track") {
  patchPlayback({ repeat: mode });
  return control(() => api(`/me/player/repeat?state=${mode}`, { method: "PUT" }));
}

let volumeTimer: ReturnType<typeof setTimeout> | null = null;
export function spotifyVolume(pct: number) {
  if (state.playback?.device) patchPlayback({ device: { ...state.playback.device, volume: pct } });
  // Wait until the slider stops, so dragging it doesn't send fifty requests.
  if (volumeTimer) clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => {
    control(() => api(`/me/player/volume?volume_percent=${Math.round(pct)}`, { method: "PUT" }));
  }, 250);
}

/** Play a song from the queue right away: skip forward to it. */
export async function spotifySkipTo(index: number) {
  for (let i = 0; i <= index; i++) await control(() => api("/me/player/next", { method: "POST" }));
}

// ---------------------------------------------------------------------
// In-browser player (Web Playback SDK, Premium)
// ---------------------------------------------------------------------

interface WebPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  activateElement(): Promise<void>;
  addListener(event: string, cb: (arg: { device_id?: string; message?: string }) => void): boolean;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (opts: {
        name: string;
        getOAuthToken: (cb: (t: string) => void) => void;
        volume?: number;
      }) => WebPlayer;
    };
  }
}

let webPlayer: WebPlayer | null = null;
let sdkLoading: Promise<void> | null = null;

function loadSdk() {
  if (window.Spotify) return Promise.resolve();
  sdkLoading ??= new Promise<void>((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    s.async = true;
    s.onerror = () => {
      sdkLoading = null;
      reject(new Error("Couldn't load Spotify's player."));
    };
    document.body.appendChild(s);
  });
  return sdkLoading;
}

/** Turn this tab into a Spotify device and move playback here. Call from a click (browsers block sound otherwise). */
export async function playInBrowser() {
  if (state.web === "loading") return;
  if (webPlayer && state.webDeviceId) return transferHere(state.webDeviceId);
  set({ web: "loading", error: null });
  try {
    await loadSdk();
    const player = new window.Spotify!.Player({
      name: "studydough",
      getOAuthToken: (cb) => {
        token().then((t) => t && cb(t));
      },
      volume: 0.6,
    });
    player.addListener("ready", ({ device_id }) => {
      set({ web: "ready", webDeviceId: device_id ?? null });
      if (device_id) transferHere(device_id);
    });
    player.addListener("not_ready", () => set({ webDeviceId: null }));
    player.addListener("player_state_changed", () => schedule(300));
    player.addListener("account_error", () => set({ web: "error", premiumNeeded: true }));
    player.addListener("authentication_error", ({ message }) =>
      set({ web: "error", error: message?.includes("scope") ? "Connect Spotify again to play here." : (message ?? null) }),
    );
    player.addListener("initialization_error", () =>
      set({ web: "error", error: "This browser can't play Spotify (it needs DRM support)." }),
    );
    webPlayer = player;
    await player.activateElement().catch(() => {});
    const ok = await player.connect();
    if (!ok) set({ web: "error", error: "Spotify's player didn't start." });
  } catch (e) {
    set({ web: "error", error: (e as Error).message });
  }
}

function transferHere(deviceId: string) {
  return control(() => api("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [deviceId], play: true }) }));
}

/** Move playback to another of your devices (or here). */
export function spotifyTransfer(deviceId: string) {
  return transferHere(deviceId);
}

export async function spotifyDevices() {
  try {
    const d = await api<{ devices: { id: string; name: string; type: string; is_active: boolean }[] }>(
      "/me/player/devices",
    );
    return d?.devices ?? [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------
// Cover colour (for the player's background, like Spotify's own)
// ---------------------------------------------------------------------

const colorCache = new Map<string, string | null>();

/** An average, slightly darkened colour of the cover, or null if the picture can't be read. */
export function coverColor(url: string): Promise<string | null> {
  if (colorCache.has(url)) return Promise.resolve(colorCache.get(url)!);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 16;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, 16, 16);
        const d = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0,
          g = 0,
          b = 0,
          n = 0;
        for (let i = 0; i < d.length; i += 4) {
          // Skip near-white and near-black pixels: they make every colour look grey.
          const max = Math.max(d[i], d[i + 1], d[i + 2]);
          const min = Math.min(d[i], d[i + 1], d[i + 2]);
          if (max < 25 || min > 235) continue;
          const w = 1 + (max - min) / 64; // favour colourful pixels
          r += d[i] * w;
          g += d[i + 1] * w;
          b += d[i + 2] * w;
          n += w;
        }
        if (!n) return done(null);
        // Dark enough for white text on top.
        const k = Math.min(1, 110 / Math.max(r / n, g / n, b / n, 1));
        done(`rgb(${Math.round((r / n) * k)}, ${Math.round((g / n) * k)}, ${Math.round((b / n) * k)})`);
      } catch {
        done(null);
      }
    };
    img.onerror = () => done(null);
    img.src = url;
    function done(c: string | null) {
      colorCache.set(url, c);
      resolve(c);
    }
  });
}
