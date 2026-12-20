"use client";

/**
 * Keeps YouTube embeds playing while you move between pages.
 *
 * A page's widgets go away when you navigate, and an iframe that leaves the page (or moves in it)
 * reloads, so the video would stop. Instead, every YouTube player lives here, once, in the app shell,
 * which stays put across pages. An embed widget only leaves an empty slot; the player is laid over
 * that slot. When the slot is gone (another page) the player keeps running out of sight, and a small
 * player in the corner shows what's playing, with previous, play/pause, next, a progress bar you can click to
 * jump, and stop. It's drawn in the theme's accent color so it stands out from the page.
 *
 * We talk to the player through YouTube's iframe API messages (enablejsapi=1) to know if it's playing.
 * Spotify embeds work the same way, through Spotify's own iFrame API (a controller per player).
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Music, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useData } from "@/lib/data";
import type { WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";

export type PlayerKind = "youtube" | "spotify";

interface Player {
  /** Widget id. */
  id: string;
  kind: PlayerKind;
  src: string;
  title: string;
  /** YouTube player state: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. null = unknown. */
  state: number | null;
  /** Paused from the corner bar: keep the bar so you can press play again. */
  barPaused?: boolean;
  /** Where it is in the song or video, and how long that is (seconds), as of `at` (ms). */
  pos?: number;
  dur?: number;
  at?: number;
  /** When the corner player last redrew for a new position (ms). */
  drawn?: number;
  /** Spotify: the song or episode playing now (spotify:track:…), for its name and cover. */
  uri?: string;
}

let players: Player[] = [];
/** Slots on screen, per widget. The newest wins (the drag preview, while dragging). */
const slots = new Map<string, HTMLElement[]>();
const listeners = new Set<() => void>();
const emit = () => {
  players = [...players];
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getPlayers = () => players;
const NONE: Player[] = [];

function withApi(src: string) {
  try {
    const u = new URL(src);
    u.searchParams.set("enablejsapi", "1");
    u.searchParams.set("origin", window.location.origin);
    return u.toString();
  } catch {
    return src;
  }
}

/** Called by the embed and Spotify widgets: reserve a slot for this widget's player. */
export function useVideoSlot(id: string, src: string, title: string, kind: PlayerKind = "youtube") {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const existing = players.find((p) => p.id === id);
    if (!existing) players.push({ id, kind, src, title, state: null });
    else if (existing.src !== src || existing.title !== title || existing.kind !== kind) {
      if (existing.src !== src) existing.state = null;
      existing.src = src;
      existing.title = title;
      existing.kind = kind;
    }
    const p = players.find((x) => x.id === id);
    if (p) p.barPaused = false;
    slots.set(id, [...(slots.get(id) ?? []), el]);
    emit();
    return () => {
      const left = (slots.get(id) ?? []).filter((s) => s !== el);
      if (left.length) slots.set(id, left);
      else slots.delete(id);
      emit();
    };
  }, [id, src, title, kind]);
  return ref;
}

function slotFor(id: string) {
  const list = slots.get(id);
  return list?.[list.length - 1];
}

/** The visible part of an element: its box cut down by every scrolling or clipping parent. */
function visibleBox(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  let top = 0,
    left = 0,
    bottom = window.innerHeight,
    right = window.innerWidth;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.display === "none") return null;
    if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
      const pr = p.getBoundingClientRect();
      top = Math.max(top, pr.top);
      left = Math.max(left, pr.left);
      bottom = Math.min(bottom, pr.bottom);
      right = Math.min(right, pr.right);
    }
  }
  if (r.width === 0 && r.height === 0) return null;
  return { r, clip: { top: top - r.top, left: left - r.left, bottom: r.bottom - bottom, right: r.right - right } };
}

function post(frame: HTMLIFrameElement | null, msg: object) {
  frame?.contentWindow?.postMessage(JSON.stringify(msg), "*");
}
const command = (frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) =>
  post(frame, { event: "command", func, args });

/** Store a new position. Only redraws when the corner player shows it (no slot on this page). */
function setProgress(p: Player, pos: number, dur: number) {
  const now = Date.now();
  const expected = (p.pos ?? 0) + (p.state === 1 && p.at ? (now - p.at) / 1000 : 0);
  // The players report many times a second; the corner player fills in between, so redraw only on a change
  // of song, a jump, or every few seconds.
  const redraw = dur !== p.dur || Math.abs(pos - expected) > 1.5 || now - (p.drawn ?? 0) > 3000;
  p.pos = pos;
  p.dur = dur;
  p.at = now;
  if (redraw && !slots.has(p.id)) {
    p.drawn = now;
    emit();
  }
}

// --- Spotify's iFrame API -------------------------------------------------------------------

interface SpotifyController {
  togglePlay(): void;
  seek(seconds: number): void;
  restart(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
  addListener(
    event: string,
    cb: (e: {
      data: { isPaused?: boolean; isBuffering?: boolean; position?: number; duration?: number; playingURI?: string };
    }) => void,
  ): void;
}
interface SpotifyIframeApi {
  createController(
    el: HTMLElement,
    opts: { url: string; width?: string | number; height?: string | number },
    cb: (c: SpotifyController) => void,
  ): void;
}
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
  }
}
let spotifyApi: Promise<SpotifyIframeApi> | null = null;
function loadSpotifyApi() {
  spotifyApi ??= new Promise<SpotifyIframeApi>((resolve, reject) => {
    window.onSpotifyIframeApiReady = (api) => resolve(api);
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1";
    s.async = true;
    s.onerror = () => {
      spotifyApi = null;
      reject(new Error("Spotify embed script failed to load"));
    };
    document.body.appendChild(s);
  });
  return spotifyApi;
}
const spotifyControllers = new Map<string, SpotifyController>();

/** The normal open.spotify.com address of a Spotify embed link (what the iFrame API wants). */
function spotifyPageUrl(src: string) {
  return src.replace("open.spotify.com/embed/", "open.spotify.com/").split("?")[0];
}

/** One Spotify player: a box the host moves over its slot, with Spotify's embed inside. */
function SpotifyFrame({
  p,
  register,
  onState,
}: {
  p: Player;
  register: (el: HTMLDivElement | null) => void;
  onState: (state: number, posMs?: number, durMs?: number, uri?: string) => void;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const stateRef = useRef(onState);
  useEffect(() => {
    stateRef.current = onState;
  });
  useEffect(() => {
    let ctrl: SpotifyController | null = null;
    let gone = false;
    const box = inner.current;
    const holder = document.createElement("div");
    box?.appendChild(holder);
    loadSpotifyApi()
      .then((api) =>
        api.createController(holder, { url: spotifyPageUrl(p.src), width: "100%", height: "100%" }, (c) => {
          if (gone) return c.destroy();
          ctrl = c;
          spotifyControllers.set(p.id, c);
          c.addListener("playback_update", (e) =>
            stateRef.current(
              e.data.isPaused ? 2 : e.data.isBuffering ? 3 : 1,
              e.data.position,
              e.data.duration,
              e.data.playingURI,
            ),
          );
        }),
      )
      .catch(() => {
        // No API (blocked script): fall back to a plain embed, which still plays.
        if (gone || !box) return;
        const f = document.createElement("iframe");
        f.src = p.src;
        f.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
        f.className = "block h-full w-full border-0";
        holder.replaceWith(f);
      });
    return () => {
      gone = true;
      if (ctrl) ctrl.destroy();
      spotifyControllers.delete(p.id);
      if (box) box.innerHTML = "";
    };
  }, [p.id, p.src]);
  return (
    <div
      ref={register}
      className="fixed top-0 left-0 z-[1] block overflow-hidden rounded-xl print:hidden"
      style={{ transform: "translate(-10000px, 0)", width: 320, height: 152, opacity: 0 }}
    >
      <div
        ref={inner}
        className="h-full w-full [&_iframe]:block [&_iframe]:!h-full [&_iframe]:!w-full [&_iframe]:border-0"
      />
    </div>
  );
}

/** Lives in the app shell: renders every YouTube player and keeps it lined up with its slot. */
export function VideoHost() {
  const list = useSyncExternalStore(subscribe, getPlayers, () => NONE);
  const { widgets } = useData();
  const frames = useRef(new Map<string, HTMLElement>());

  // Forget players whose widget was deleted or no longer has a link.
  useEffect(() => {
    const keep = players.filter((p) => {
      const w = widgets.find((x) => x.id === p.id);
      return (
        w &&
        (w.type === "embed" || w.type === "spotify") &&
        !!(w.config as WidgetConfigs["embed"] | WidgetConfigs["spotify"]).url
      );
    });
    if (keep.length !== players.length) {
      players = keep;
      emit();
    }
  }, [widgets]);

  // Player state from YouTube.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
      let data: {
        event?: string;
        info?: { playerState?: number; currentTime?: number; duration?: number } | number;
      };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const state =
        data.event === "onStateChange" && typeof data.info === "number"
          ? data.info
          : typeof data.info === "object" && typeof data.info?.playerState === "number"
            ? data.info.playerState
            : undefined;
      const info = typeof data.info === "object" ? data.info : undefined;
      for (const [id, f] of frames.current) {
        if ((f as HTMLIFrameElement).contentWindow === e.source) {
          const p = players.find((x) => x.id === id);
          if (!p) continue;
          if (info && (typeof info.currentTime === "number" || typeof info.duration === "number"))
            setProgress(p, info.currentTime ?? p.pos ?? 0, info.duration ?? p.dur ?? 0);
          if (state !== undefined && p.state !== state) {
            p.state = state;
            emit();
          }
        }
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  // Line each player up with its slot, every frame (slots move when you scroll, resize or drag).
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      for (const [id, f] of frames.current) {
        const slot = slotFor(id);
        const box = slot && visibleBox(slot);
        const s = f.style;
        if (box) {
          const { r, clip } = box;
          s.transform = `translate(${r.left}px, ${r.top}px)`;
          s.width = `${r.width}px`;
          s.height = `${r.height}px`;
          s.clipPath = `inset(${Math.max(0, clip.top)}px ${Math.max(0, clip.right)}px ${Math.max(0, clip.bottom)}px ${Math.max(0, clip.left)}px)`;
          s.opacity = "1";
          s.pointerEvents = slot.closest(".pointer-events-none") ? "none" : "auto";
        } else {
          // Out of sight but still playing. Not display:none, so the browser keeps it running.
          s.transform = "translate(-10000px, 0)";
          s.width = "320px";
          s.height = f.tagName === "IFRAME" ? "180px" : "152px";
          s.clipPath = "none";
          s.opacity = "0";
          s.pointerEvents = "none";
        }
      }
      raf = requestAnimationFrame(tick);
    };
    if (list.length) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [list]);

  const background = list.filter(
    (p) => !slots.has(p.id) && (p.state === 1 || p.state === 3 || (p.state === 2 && p.barPaused)),
  );

  return (
    <>
      {list.map((p) =>
        p.kind === "spotify" ? (
          <SpotifyFrame
            key={`${p.id}:${p.src}`}
            p={p}
            register={(el) => {
              if (el) frames.current.set(p.id, el);
              else frames.current.delete(p.id);
            }}
            onState={(state, posMs, durMs, uri) => {
              const x = players.find((y) => y.id === p.id);
              if (!x) return;
              if (uri && uri !== x.uri) {
                x.uri = uri;
                emit();
              }
              if (typeof posMs === "number" && typeof durMs === "number") setProgress(x, posMs / 1000, durMs / 1000);
              if (x.state !== state) {
                x.state = state;
                emit();
              }
            }}
          />
        ) : (
          <iframe
            key={`${p.id}:${p.src}`}
            ref={(el) => {
              if (el) frames.current.set(p.id, el);
              else frames.current.delete(p.id);
            }}
            src={withApi(p.src)}
            title={p.title}
            className="fixed top-0 left-0 z-[1] block border-0 print:hidden"
            style={{ transform: "translate(-10000px, 0)", width: 320, height: 180, opacity: 0 }}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            // Ask YouTube to send us its state changes.
            onLoad={(e) => post(e.currentTarget, { event: "listening", id: p.id })}
          />
        ),
      )}
      {background.length > 0 && (
        <CornerDock>
          {background.map((p) => (
            <MiniPlayer
              key={p.id}
              p={p}
              frame={() => (frames.current.get(p.id) as HTMLIFrameElement | undefined) ?? null}
            />
          ))}
        </CornerDock>
      )}
    </>
  );
}

/** Paused from the corner player: keep it showing so you can press play again. */
function markBarPaused(id: string, paused: boolean) {
  const x = players.find((y) => y.id === id);
  if (x) x.barPaused = paused;
}

const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * The corner player for something that plays on another page: title, previous / play-pause / next, a
 * progress bar you can click to jump, and stop. Accent colored, so it doesn't melt into the page.
 */
function MiniPlayer({ p, frame }: { p: Player; frame: () => HTMLIFrameElement | null }) {
  const playing = p.state === 1 || p.state === 3;
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const meta = useSpotifyMeta(p.kind === "spotify" ? p.uri : undefined);
  // While playing, move the bar along between updates from the player.
  const [now, setNow] = useState(() => p.at ?? 0);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [playing]);
  const dur = p.dur ?? 0;
  const pos = Math.min(dur, (p.pos ?? 0) + (playing && p.at ? Math.max(0, now - p.at) / 1000 : 0));
  const spotify = p.kind === "spotify";
  const ctrl = () => spotifyControllers.get(p.id);
  const seek = (sec: number) => {
    if (spotify) ctrl()?.seek(sec);
    else command(frame(), "seekTo", [sec, true]);
    setProgress(p, sec, dur);
  };
  const toggle = () => {
    markBarPaused(p.id, playing);
    if (spotify) {
      if (playing) ctrl()?.pause();
      else ctrl()?.resume();
    } else command(frame(), playing ? "pauseVideo" : "playVideo");
  };
  const previous = () => {
    // Like every music player: back to the start of this song, or to the previous video near its start.
    if (spotify) {
      ctrl()?.restart();
      setProgress(p, 0, dur);
    } else if (pos > 3) seek(0);
    else command(frame(), "previousVideo");
  };
  const next = () => {
    if (spotify) {
      // Spotify's embed has no "next" command: jumping to the very end makes a playlist or album go on to
      // its next song, the same as when a song ends by itself.
      if (dur > 1) seek(dur - 0.25);
    } else command(frame(), "nextVideo");
  };
  const btn = "flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/15 disabled:opacity-40";
  const big = hover || pinned;
  return (
    <div
      className={`max-w-full rounded-2xl bg-accent text-sm text-accent-fg shadow-xl ring-1 ring-black/10 transition-[width,padding] duration-200 ${
        big ? "w-72 px-3 pt-2 pb-2.5" : "w-56 px-3 py-1.5"
      }`}
      role="region"
      aria-label={t("Now playing")}
      // Small by default; full size while the mouse is over it (or after a tap on a phone, which has no hover).
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHover(false)}
    >
      <div className="flex items-center gap-2">
        <button
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => setPinned((v) => !v)}
          aria-expanded={big}
          title={big ? t("Smaller") : t("Show controls")}
        >
          {meta?.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={meta.cover}
              alt=""
              className={`shrink-0 rounded-md object-cover shadow-sm transition-all ${big ? "h-10 w-10" : "h-6 w-6"}`}
            />
          ) : (
            <Music size={14} className={`shrink-0 ${playing ? "" : "opacity-60"}`} aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{meta?.title || p.title}</span>
            {big && meta?.title && <span className="block truncate text-xs opacity-75">{p.title}</span>}
          </span>
        </button>
        {!big && (
          <button
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-black/15"
            onClick={toggle}
            aria-label={playing ? t("Pause") : t("Play")}
            title={playing ? t("Pause") : t("Play")}
          >
            {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
        )}
        <button
          className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-80 hover:bg-black/15 hover:opacity-100"
          onClick={() => {
            players = players.filter((x) => x.id !== p.id);
            emit();
          }}
          aria-label={t("Stop")}
          title={t("Stop")}
        >
          <X size={14} />
        </button>
      </div>
      {!big && dur > 0 && (
        <div className="mt-1 h-0.5 rounded-full bg-black/20" aria-hidden>
          <div className="h-full rounded-full bg-accent-fg" style={{ width: `${(pos / dur) * 100}%` }} />
        </div>
      )}
      {big && (
        <div className="mt-1 flex items-center gap-1">
          <button className={btn} onClick={previous} aria-label={t("Previous")} title={t("Previous")}>
            <SkipBack size={15} fill="currentColor" />
          </button>
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-fg text-accent hover:opacity-90"
            onClick={toggle}
            aria-label={playing ? t("Pause") : t("Play")}
            title={playing ? t("Pause") : t("Play")}
          >
            {playing ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="ml-0.5" />
            )}
          </button>
          <button
            className={btn}
            onClick={next}
            disabled={spotify && dur <= 1}
            aria-label={t("Next")}
            title={t("Next")}
          >
            <SkipForward size={15} fill="currentColor" />
          </button>
          <div className="ml-1.5 min-w-0 flex-1">
            <div
              className={`relative h-1.5 rounded-full bg-black/20 ${dur ? "cursor-pointer" : ""}`}
              onClick={(e) => {
                if (!dur) return;
                const r = e.currentTarget.getBoundingClientRect();
                seek(((e.clientX - r.left) / r.width) * dur);
              }}
              role="slider"
              aria-label={t("Position")}
              aria-valuemin={0}
              aria-valuemax={Math.round(dur)}
              aria-valuenow={Math.round(pos)}
              tabIndex={dur ? 0 : -1}
              onKeyDown={(e) => {
                if (!dur) return;
                if (e.key === "ArrowRight") seek(Math.min(dur, pos + 10));
                if (e.key === "ArrowLeft") seek(Math.max(0, pos - 10));
              }}
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-accent-fg"
                style={{ width: dur ? `${(pos / dur) * 100}%` : "0%" }}
              />
            </div>
            <div className="mt-0.5 flex justify-between text-[10px] tabular-nums opacity-80">
              <span>{dur ? clock(pos) : "–:––"}</span>
              <span>{dur ? clock(dur) : "–:––"}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Song name and cover art ------------------------------------------------------------------

type SongMeta = { title: string | null; cover: string | null };
const songMeta = new Map<string, SongMeta | Promise<SongMeta | null>>();

/** Name and cover of a Spotify song or episode, through /api/spotify-track (cached for this visit). */
function useSpotifyMeta(uri: string | undefined) {
  const [got, setGot] = useState<{ uri: string; meta: SongMeta } | null>(null);
  useEffect(() => {
    if (!uri) return;
    let live = true;
    const known = songMeta.get(uri);
    const job =
      known instanceof Promise || !known
        ? ((known as Promise<SongMeta | null> | undefined) ??
          fetch(`/api/spotify-track?uri=${encodeURIComponent(uri)}`)
            .then((r) => (r.ok ? (r.json() as Promise<SongMeta>) : null))
            .catch(() => null))
        : Promise.resolve(known);
    if (!known) {
      songMeta.set(uri, job);
      job.then((m) => (m ? songMeta.set(uri, m) : songMeta.delete(uri)));
    }
    job.then((m) => live && m && setGot({ uri, meta: m }));
    return () => {
      live = false;
    };
  }, [uri]);
  return got && got.uri === uri ? got.meta : null;
}

// --- Where the corner player sits ------------------------------------------------------------

type Corner = "bl" | "br" | "tl" | "tr";
const CORNER_KEY = "sd-player-corner";
const CORNERS: Record<Corner, string> = {
  // On phones the bottom corners sit above the tab bar.
  bl: "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 items-start md:bottom-4 md:left-4",
  br: "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 items-end md:bottom-4 md:right-4",
  tl: "top-16 left-3 items-start md:left-4",
  tr: "top-16 right-3 items-end md:right-4",
};
const cornerListeners = new Set<() => void>();
function readCorner(): Corner {
  try {
    const v = localStorage.getItem(CORNER_KEY);
    return v === "br" || v === "tl" || v === "tr" ? v : "bl";
  } catch {
    return "bl";
  }
}
function saveCorner(c: Corner) {
  try {
    localStorage.setItem(CORNER_KEY, c);
  } catch {}
  cornerListeners.forEach((l) => l());
}
const subscribeCorner = (l: () => void) => {
  cornerListeners.add(l);
  return () => cornerListeners.delete(l);
};

/**
 * Holds the corner player(s). Drag it anywhere and let go: it moves to the nearest corner of the screen and
 * stays there next time (remembered on this device).
 */
function CornerDock({ children }: { children: React.ReactNode }) {
  const corner = useSyncExternalStore(subscribeCorner, readCorner, () => "bl" as Corner);
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  return (
    <div
      ref={ref}
      className={`fixed z-40 flex max-w-[calc(100vw-1.5rem)] touch-none flex-col gap-2 select-none print:hidden ${CORNERS[corner]} ${
        offset ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={
        offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : { transition: "transform 0.2s ease-out" }
      }
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as HTMLElement).closest('[role="slider"]')) return;
        // Follow the pointer on the whole window, so a quick drag that leaves the player still counts.
        const start = { x: e.clientX, y: e.clientY };
        const id = e.pointerId;
        let moved = false;
        const move = (ev: PointerEvent) => {
          if (ev.pointerId !== id) return;
          const dx = ev.clientX - start.x;
          const dy = ev.clientY - start.y;
          if (!moved && Math.hypot(dx, dy) < 6) return;
          moved = true;
          setOffset({ x: dx, y: dy });
        };
        const end = (ev: PointerEvent) => {
          if (ev.pointerId !== id) return;
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          window.removeEventListener("pointercancel", end);
          setOffset(null);
          if (!moved || ev.type === "pointercancel") return;
          const left = ev.clientX < window.innerWidth / 2;
          const top = ev.clientY < window.innerHeight / 2;
          saveCorner(top ? (left ? "tl" : "tr") : left ? "bl" : "br");
          // A drag isn't a click: don't let it press the button it started on.
          const stop = (c: MouseEvent) => {
            c.stopPropagation();
            c.preventDefault();
          };
          window.addEventListener("click", stop, { capture: true, once: true });
          setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
      }}
    >
      {children}
    </div>
  );
}
