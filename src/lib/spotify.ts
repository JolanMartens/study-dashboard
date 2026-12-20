"use client";

/**
 * "Log in with Spotify" for the Spotify widget's account mode. With it, the widget shows what's playing on
 * any of your devices (your phone, the desktop app…) and controls it, and it can make this browser a Spotify
 * player too (Web Playback SDK).
 *
 * It uses Spotify's Authorization Code flow with PKCE, which is meant for apps that run in the browser: no
 * client secret, so no server is involved. The tokens stay on this device (localStorage) and only go to
 * Spotify. Set NEXT_PUBLIC_SPOTIFY_CLIENT_ID on Vercel (see README › Spotify account).
 *
 * Spotify's rules for small apps (2026): at most 5 people can log in, each added by email in the Spotify
 * developer dashboard, and they need Spotify Premium.
 */

import { useEffect, useState, useSyncExternalStore } from "react";

export const SPOTIFY_CLIENT_ID = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "";
const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  // The Web Playback SDK (play in this browser) needs these three.
  "streaming",
  "user-read-email",
  "user-read-private",
].join(" ");
const TOKENS = "sd-spotify-tokens";
/** SHA-256 hashes of the allowed email addresses (see SPOTIFY_USERS in next.config.ts). Empty: everyone. */
const USER_HASHES = (process.env.NEXT_PUBLIC_SPOTIFY_USER_HASHES ?? "").split(",").filter(Boolean);

/**
 * May this studydough account use the account mode? Only when logging in with Spotify is set up, and the
 * account's email is on the site owner's list (if there is one). Null while checking.
 */
export function useSpotifyAllowed(email: string | null | undefined): boolean | null {
  const [hit, setHit] = useState<{ email: string; ok: boolean } | null>(null);
  const key = (email ?? "").trim().toLowerCase();
  useEffect(() => {
    if (!SPOTIFY_CLIENT_ID || !USER_HASHES.length || !key) return;
    let live = true;
    crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(key))
      .then((buf) => {
        const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
        if (live) setHit({ email: key, ok: USER_HASHES.includes(hex) });
      })
      .catch(() => live && setHit({ email: key, ok: false }));
    return () => {
      live = false;
    };
  }, [key]);
  if (!SPOTIFY_CLIENT_ID) return false;
  if (!USER_HASHES.length) return true;
  if (!key) return false;
  return hit && hit.email === key ? hit.ok : null;
}
const PENDING = "sd-spotify-login";
const API = "https://api.spotify.com/v1";

type Tokens = { access: string; refresh: string; expires: number };

const redirectUri = () => `${window.location.origin}/spotify-callback`;

function b64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function readTokens(): Tokens | null {
  try {
    const v = JSON.parse(localStorage.getItem(TOKENS) ?? "null");
    return v && typeof v.access === "string" ? v : null;
  } catch {
    return null;
  }
}
function writeTokens(t: Tokens | null) {
  try {
    if (t) localStorage.setItem(TOKENS, JSON.stringify(t));
    else localStorage.removeItem(TOKENS);
  } catch {}
  authListeners.forEach((l) => l());
}

// ---------- Logged in or not (shared by every widget) ----------

const authListeners = new Set<() => void>();
const subscribeAuth = (l: () => void) => {
  authListeners.add(l);
  return () => authListeners.delete(l);
};
const loggedIn = () => !!readTokens();

export function useSpotifyLogin() {
  return useSyncExternalStore(subscribeAuth, loggedIn, () => false);
}

/** Go to Spotify's login page. Comes back on /spotify-callback, then to the page you were on. */
export async function spotifyLogin() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, back: window.location.pathname }));
  const q = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: SCOPES,
    state,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${q}`;
}

/** On /spotify-callback: trade the code for tokens. Gives back the page to return to. */
export async function finishSpotifyLogin(params: URLSearchParams): Promise<string> {
  const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? "null") as {
    verifier: string;
    state: string;
    back: string;
  } | null;
  sessionStorage.removeItem(PENDING);
  const back = pending?.back && pending.back.startsWith("/") ? pending.back : "/";
  if (params.get("error")) throw new Error(params.get("error") === "access_denied" ? "denied" : params.get("error")!);
  const code = params.get("code");
  if (!pending || !code || params.get("state") !== pending.state) throw new Error("expired");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      client_id: SPOTIFY_CLIENT_ID,
      code_verifier: pending.verifier,
    }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const d = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  writeTokens({ access: d.access_token, refresh: d.refresh_token, expires: Date.now() + d.expires_in * 1000 });
  return back;
}

export function spotifyLogout() {
  writeTokens(null);
  sdk.player?.disconnect();
  sdk.player = null;
  sdk.deviceId = null;
  setNow(null);
}

let refreshing: Promise<string | null> | null = null;
/** A valid access token (refreshed when it's about to run out), or null when logged out. */
export async function spotifyToken(): Promise<string | null> {
  const t = readTokens();
  if (!t) return null;
  if (t.expires - Date.now() > 60_000) return t.access;
  refreshing ??= (async () => {
    try {
      const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: t.refresh,
          client_id: SPOTIFY_CLIENT_ID,
        }),
      });
      if (res.status === 400 || res.status === 401) {
        writeTokens(null); // revoked: log in again
        return null;
      }
      if (!res.ok) return null;
      const d = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
      const next = {
        access: d.access_token,
        refresh: d.refresh_token ?? t.refresh,
        expires: Date.now() + d.expires_in * 1000,
      };
      writeTokens(next);
      return next.access;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function api(path: string, init: RequestInit = {}): Promise<Response | null> {
  const token = await spotifyToken();
  if (!token) return null;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (res.status === 401) writeTokens(null);
  return res;
}

// ---------- What's playing, on any device ----------

export interface NowPlaying {
  playing: boolean;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  uri: string;
  progress: number; // ms
  duration: number; // ms
  at: number; // when progress was measured (Date.now())
  device: { id: string | null; name: string; type: string } | null;
  shuffle: boolean;
}
export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  active: boolean;
}

let now: NowPlaying | null = null;
/** "error": Spotify refused (not on the app's user list, not Premium, or too many requests). */
type Status = "idle" | "ok" | "nothing" | "error";
let status = "idle" as Status;
let lastError = "";
const nowListeners = new Set<() => void>();
function setNow(n: NowPlaying | null) {
  now = n;
  snapshot = { now, status, error: lastError };
  nowListeners.forEach((l) => l());
}
let snapshot: { now: NowPlaying | null; status: Status; error: string } = { now, status, error: lastError };

async function poll() {
  const res = await api("/me/player?additional_types=episode").catch(() => null);
  if (!res) return;
  if (res.status === 204) {
    status = "nothing";
    lastError = "";
    return setNow(null);
  }
  if (!res.ok) {
    status = "error";
    lastError = res.status === 403 ? "forbidden" : res.status === 429 ? "busy" : `${res.status}`;
    return setNow(now);
  }
  type Img = { url: string; width?: number };
  const d = (await res.json()) as {
    is_playing: boolean;
    progress_ms: number | null;
    shuffle_state?: boolean;
    device?: { id: string | null; name: string; type: string };
    item?: {
      name: string;
      uri: string;
      duration_ms: number;
      artists?: { name: string }[];
      album?: { name: string; images?: Img[] };
      show?: { name: string; images?: Img[] };
      images?: Img[];
    } | null;
  };
  status = d.item ? "ok" : "nothing";
  lastError = "";
  const it = d.item;
  const images = it?.album?.images ?? it?.images ?? it?.show?.images ?? [];
  // A cover of about 300 px (Spotify sends 640, 300 and 64).
  const cover =
    [...images].sort((a, b) => Math.abs((a.width ?? 300) - 300) - Math.abs((b.width ?? 300) - 300))[0]?.url ?? null;
  setNow(
    it
      ? {
          playing: d.is_playing,
          title: it.name,
          artist: it.artists?.map((a) => a.name).join(", ") ?? it.show?.name ?? "",
          album: it.album?.name ?? it.show?.name ?? "",
          cover,
          uri: it.uri,
          progress: d.progress_ms ?? 0,
          duration: it.duration_ms,
          at: Date.now(),
          device: d.device ? { id: d.device.id, name: d.device.name, type: d.device.type } : null,
          shuffle: !!d.shuffle_state,
        }
      : null,
  );
}

let watchers = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
function loop() {
  timer = null;
  if (!watchers) return;
  poll().finally(() => {
    if (!watchers || timer) return;
    // Every 3 s while you look at the page, every 20 s when it's in the background.
    const wait = document.visibilityState === "visible" ? 3000 : 20000;
    timer = setTimeout(loop, wait);
  });
}
function refreshSoon(ms = 400) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(loop, ms);
}

/** What's playing on your Spotify account, kept up to date while any component uses it. */
export function useSpotifyNow() {
  const on = useSpotifyLogin();
  useEffect(() => {
    if (!on) return;
    watchers++;
    if (watchers === 1) refreshSoon(0);
    const onVis = () => document.visibilityState === "visible" && refreshSoon(0);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      watchers--;
      document.removeEventListener("visibilitychange", onVis);
      if (!watchers && timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
  }, [on]);
  const snap = useSyncExternalStore(
    (l) => {
      nowListeners.add(l);
      return () => nowListeners.delete(l);
    },
    () => snapshot,
    () => snapshot,
  );
  return { loggedIn: on, ...snap };
}

// ---------- Controls ----------

/** Change it on screen right away, then ask Spotify (and check again shortly after). */
function optimistic(patch: Partial<NowPlaying>) {
  if (now) setNow({ ...now, ...patch });
}

export const spotifyControls = {
  async play() {
    optimistic({ playing: true, at: Date.now() });
    await api("/me/player/play", { method: "PUT" });
    refreshSoon();
  },
  async pause() {
    if (now) optimistic({ playing: false, progress: currentProgress(now), at: Date.now() });
    await api("/me/player/pause", { method: "PUT" });
    refreshSoon();
  },
  async next() {
    await api("/me/player/next", { method: "POST" });
    refreshSoon(500);
  },
  async previous() {
    await api("/me/player/previous", { method: "POST" });
    refreshSoon(500);
  },
  async seek(ms: number) {
    optimistic({ progress: ms, at: Date.now() });
    await api(`/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`, { method: "PUT" });
    refreshSoon();
  },
  async shuffle(on: boolean) {
    optimistic({ shuffle: on });
    await api(`/me/player/shuffle?state=${on}`, { method: "PUT" });
    refreshSoon();
  },
  async devices(): Promise<SpotifyDevice[]> {
    const res = await api("/me/player/devices");
    if (!res?.ok) return [];
    const d = (await res.json()) as { devices: { id: string; name: string; type: string; is_active: boolean }[] };
    return d.devices.filter((x) => x.id).map((x) => ({ id: x.id, name: x.name, type: x.type, active: x.is_active }));
  },
  /** Move the music to another device (keeps playing). */
  async transfer(deviceId: string) {
    await api("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [deviceId], play: true }) });
    refreshSoon(800);
  },
};

export function currentProgress(n: NowPlaying, at = Date.now()) {
  return Math.min(n.duration, n.progress + (n.playing ? at - n.at : 0));
}

// ---------- Play in this browser (Web Playback SDK) ----------

interface SdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  activateElement?(): Promise<void>;
  addListener(event: string, cb: (e: { device_id?: string; message?: string }) => void): void;
}
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => SdkPlayer;
    };
  }
}
const sdk: { player: SdkPlayer | null; deviceId: string | null; loading: Promise<string> | null } = {
  player: null,
  deviceId: null,
  loading: null,
};

/**
 * Make this browser a Spotify device ("studydough") and move the music here. Needs Premium. Call it from a
 * click, so the browser allows sound.
 */
export async function playInThisBrowser(): Promise<void> {
  sdk.loading ??= new Promise<string>((resolve, reject) => {
    const start = () => {
      const player = new window.Spotify!.Player({
        name: "studydough",
        getOAuthToken: (cb) => void spotifyToken().then((t) => t && cb(t)),
        volume: 0.7,
      });
      player.addListener("ready", (e) => {
        sdk.deviceId = e.device_id ?? null;
        if (sdk.deviceId) resolve(sdk.deviceId);
      });
      for (const ev of ["initialization_error", "authentication_error", "account_error"])
        player.addListener(ev, (e) => reject(new Error(ev === "account_error" ? "premium" : e.message || ev)));
      sdk.player = player;
      player.connect();
    };
    if (window.Spotify) return start();
    window.onSpotifyWebPlaybackSDKReady = start;
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    s.async = true;
    s.onerror = () => reject(new Error("sdk"));
    document.body.appendChild(s);
  }).catch((e) => {
    sdk.loading = null;
    throw e;
  });
  await sdk.player?.activateElement?.();
  const id = await sdk.loading;
  await spotifyControls.transfer(id);
}
