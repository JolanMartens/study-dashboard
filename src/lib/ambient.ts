import { t } from "@/lib/i18n";
/**
 * Ambient focus sounds, made in the browser with the Web Audio API.
 * No sound files are downloaded: every sound is shaped from generated noise.
 * One shared mixer, so the widget and focus mode control the same sounds.
 */

export const SOUNDS = [
  { id: "rain", label: t("Rain"), icon: "cloud-rain" },
  { id: "ocean", label: t("Waves"), icon: "waves" },
  { id: "fire", label: t("Fireplace"), icon: "flame" },
  { id: "wind", label: t("Wind"), icon: "wind" },
  { id: "brown", label: t("Brown noise"), icon: "audio-waveform" },
  { id: "white", label: t("White noise"), icon: "audio-lines" },
] as const;
export type SoundId = (typeof SOUNDS)[number]["id"];

export interface AmbientState {
  playing: boolean;
  volumes: Record<SoundId, number>; // 0..1
}

const KEY = "ambient-mix";
const DEFAULT: AmbientState = {
  playing: false,
  volumes: { rain: 0.5, ocean: 0, fire: 0, wind: 0, brown: 0, white: 0 },
};

let state: AmbientState = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const voices = new Map<SoundId, { gain: GainNode; stop: () => void }>();
const buffers = new Map<string, AudioBuffer>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved?.volumes) state = { playing: false, volumes: { ...DEFAULT.volumes, ...saved.volumes } };
  } catch {}
}

function emit() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ volumes: state.volumes }));
  } catch {}
  listeners.forEach((l) => l());
}

export function subscribeAmbient(l: () => void) {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
}
export function getAmbient() {
  load();
  return state;
}
export const SERVER_AMBIENT = DEFAULT;

// ---------- noise buffers ----------

function noise(kind: "white" | "pink" | "brown" | "crackle"): AudioBuffer {
  const cached = buffers.get(kind);
  if (cached) return cached;
  const c = ctx!;
  const len = c.sampleRate * 8;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.5;
      else if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        // Crackles: short random pops that fade quickly.
        d[i] = 0;
      }
    }
    if (kind === "crackle") {
      const pops = 70 + Math.random() * 40;
      for (let p = 0; p < pops; p++) {
        const at = Math.floor(Math.random() * (len - 4000));
        const amp = 0.2 + Math.random() * 0.6;
        const dur = 200 + Math.random() * 1600;
        for (let j = 0; j < dur; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (dur / 5));
      }
    }
  }
  buffers.set(kind, buf);
  return buf;
}

function source(kind: Parameters<typeof noise>[0]) {
  const s = ctx!.createBufferSource();
  s.buffer = noise(kind);
  s.loop = true;
  // Start at a random spot so two sounds made from the same noise don't line up.
  s.start(0, Math.random() * 8);
  return s;
}

function lfo(freq: number, depth: number, target: AudioParam) {
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.frequency.value = freq;
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  return o;
}

function makeVoice(id: SoundId) {
  const c = ctx!;
  const out = c.createGain();
  out.gain.value = 0;
  out.connect(master!);
  const nodes: AudioScheduledSourceNode[] = [];

  if (id === "white") {
    const s = source("white");
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 9000;
    s.connect(lp).connect(out);
    nodes.push(s);
  } else if (id === "brown") {
    const s = source("brown");
    s.connect(out);
    nodes.push(s);
  } else if (id === "rain") {
    const s = source("pink");
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 500;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 7000;
    const drops = source("crackle");
    const dropsHp = c.createBiquadFilter();
    dropsHp.type = "highpass";
    dropsHp.frequency.value = 2500;
    const dropsGain = c.createGain();
    dropsGain.gain.value = 0.25;
    s.connect(hp).connect(lp).connect(out);
    drops.connect(dropsHp).connect(dropsGain).connect(out);
    nodes.push(s, drops);
  } else if (id === "ocean") {
    const s = source("brown");
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const swell = c.createGain();
    swell.gain.value = 0.55;
    s.connect(lp).connect(swell).connect(out);
    nodes.push(s, lfo(0.09, 0.45, swell.gain), lfo(0.09, 500, lp.frequency));
  } else if (id === "wind") {
    const s = source("pink");
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 500;
    bp.Q.value = 0.8;
    const g = c.createGain();
    g.gain.value = 1.6;
    s.connect(bp).connect(g).connect(out);
    nodes.push(s, lfo(0.13, 300, bp.frequency), lfo(0.07, 0.5, g.gain));
  } else if (id === "fire") {
    const rumble = source("brown");
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 350;
    const crack = source("crackle");
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 0.6;
    rumble.connect(lp).connect(out);
    crack.connect(bp).connect(out);
    nodes.push(rumble, crack);
  }

  return {
    gain: out,
    stop: () => {
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {}
      });
      out.disconnect();
    },
  };
}

function sync() {
  if (!state.playing) {
    voices.forEach((v) => v.stop());
    voices.clear();
    return;
  }
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  for (const { id } of SOUNDS) {
    const vol = state.volumes[id];
    let v = voices.get(id);
    if (vol > 0 && !v) {
      v = makeVoice(id);
      voices.set(id, v);
    }
    if (v) {
      // Gentle fade so changes never click.
      v.gain.gain.setTargetAtTime(vol * vol, ctx.currentTime, 0.15);
      if (vol === 0) {
        const old = v;
        voices.delete(id);
        setTimeout(() => old.stop(), 800);
      }
    }
  }
}

export function setAmbientPlaying(playing: boolean) {
  load();
  state = { ...state, playing };
  // Pressing play with everything at zero would be silent: bring rain up.
  if (playing && Object.values(state.volumes).every((v) => v === 0))
    state = { ...state, volumes: { ...state.volumes, rain: 0.5 } };
  sync();
  emit();
}

export function setAmbientVolume(id: SoundId, volume: number) {
  load();
  state = { ...state, volumes: { ...state.volumes, [id]: volume } };
  if (volume > 0 && !state.playing) state = { ...state, playing: true };
  sync();
  emit();
}
