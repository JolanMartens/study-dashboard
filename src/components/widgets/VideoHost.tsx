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
  /** Spotify: name and artist of that song, from the playlist's song list (shown before the cover loads). */
  song?: string;
  artist?: string;
}

let players: Player[] = [];
/** Slots on screen, per widget. The newest wins (the drag preview, while dragging). */
const slots = new Map<string, HTMLElement[]>();
/**
 * Widgets that draw their own player (the themed Spotify styles): Spotify plays out of sight, and the widget
 * shows its own cover, name and buttons. Counted per widget id, like slots.
 */
const headless = new Map<string, number>();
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
export function useVideoSlot(
  id: string,
  src: string,
  title: string,
  kind: PlayerKind = "youtube",
  /** The widget draws its own player: keep the real one out of sight (and out of the corner). */
  hidden = false,
) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el && !hidden) return;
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
    if (hidden || !el) {
      headless.set(id, (headless.get(id) ?? 0) + 1);
      emit();
      return () => {
        const n = (headless.get(id) ?? 1) - 1;
        if (n > 0) headless.set(id, n);
        else headless.delete(id);
        emit();
      };
    }
    slots.set(id, [...(slots.get(id) ?? []), el]);
    emit();
    return () => {
      const left = (slots.get(id) ?? []).filter((s) => s !== el);
      if (left.length) slots.set(id, left);
      else slots.delete(id);
      emit();
    };
  }, [id, src, title, kind, hidden]);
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
  play(): void;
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

type ListTrack = { uri: string; title: string; artist: string; duration: number };
/** The songs of a playlist or album, per Spotify address (from /api/spotify-track?list=…). */
const songLists = new Map<string, ListTrack[] | null>();
const songListLoading = new Set<string>();
/** Which song of its list each player is on, per widget id. */
const songIndex = new Map<string, number>();

function loadSongList(src: string) {
  const uri = spotifyUriOf(src);
  if (!uri || !/:(playlist|album):/.test(uri) || songLists.has(uri) || songListLoading.has(uri)) return;
  songListLoading.add(uri);
  fetch(`/api/spotify-track?list=${encodeURIComponent(uri)}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ tracks?: ListTrack[] }>) : null))
    .then((d) => songLists.set(uri, d?.tracks?.length ? d.tracks : null))
    .catch(() => {})
    .finally(() => songListLoading.delete(uri));
}

/**
 * Which song of the playlist is playing. Spotify's embed doesn't say, so: the song it names if it's in the
 * list; otherwise the song with this length (the next one in the list if several have it); otherwise (all
 * 30-second previews, say) the song after the last one.
 */
function matchSong(p: Player, hint: string, durMs?: number): ListTrack | null {
  const key = spotifyUriOf(p.src);
  const list = key ? songLists.get(key) : null;
  if (!list?.length) return null;
  const last = songIndex.get(p.id) ?? -1;
  let idx = hint.startsWith("spotify:track:") ? list.findIndex((t) => t.uri === hint) : -1;
  if (idx < 0 && durMs && durMs !== 30000) {
    const near = list.flatMap((t, i) => (t.duration && Math.abs(t.duration - durMs) < 1500 ? [i] : []));
    if (near.length) idx = near.find((i) => i > last) ?? near[0];
  }
  // No way to tell: move on only if the last song had been playing a while (it ended, or you pressed next).
  if (idx < 0) idx = last < 0 ? 0 : (p.pos ?? 0) > 5 ? (last + 1) % list.length : last;
  songIndex.set(p.id, idx);
  return list[idx];
}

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
    loadSongList(p.src);
    loadSpotifyApi()
      .then((api) =>
        api.createController(holder, { url: spotifyPageUrl(p.src), width: "100%", height: "100%" }, (c) => {
          if (gone) return c.destroy();
          ctrl = c;
          spotifyControllers.set(p.id, c);
          emit(); // the themed widget styles enable their buttons now
          // A new song started (or the length changed, also a new song): tell the host, which works out
          // which song of the playlist it is. "*" means "a new song, Spotify didn't say which".
          let lastDur = -1;
          c.addListener("playback_started", () => {
            // The next update (with the new song's length) works out which song it is.
            lastDur = -1;
          });
          c.addListener("playback_update", (e) => {
            const d = e.data.duration;
            const changed = typeof d === "number" && d > 0 && d !== lastDur;
            if (changed) lastDur = d;
            stateRef.current(
              e.data.isPaused ? 2 : e.data.isBuffering ? 3 : 1,
              e.data.position,
              d,
              changed ? e.data.playingURI || "*" : undefined,
            );
          });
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
      // A little rounder than Spotify's own 12px corners and no light canvas behind the embed, so no white
      // specks show at the corners on a dark or colored page.
      className="fixed top-0 left-0 z-[1] block overflow-hidden rounded-[14px] bg-transparent print:hidden"
      style={{ transform: "translate(-10000px, 0)", width: 320, height: 152, opacity: 0 }}
    >
      <div
        ref={inner}
        className="h-full w-full [&_iframe]:block [&_iframe]:!h-full [&_iframe]:!w-full [&_iframe]:border-0 [&_iframe]:bg-transparent [&_iframe]:[color-scheme:normal]"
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
          s.clipPath = `inset(${Math.max(0, clip.top)}px ${Math.max(0, clip.right)}px ${Math.max(0, clip.bottom)}px ${Math.max(0, clip.left)}px${f.tagName === "IFRAME" ? "" : " round 14px"})`;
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
    (p) =>
      !slots.has(p.id) && !headless.has(p.id) && (p.state === 1 || p.state === 3 || (p.state === 2 && p.barPaused)),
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
              // uri is set when a song may have changed (see SpotifyFrame).
              const x = players.find((y) => y.id === p.id);
              if (!x) return;
              const track = uri ? matchSong(x, uri, durMs) : null;
              if (track && track.uri !== x.uri) {
                x.uri = track.uri;
                x.song = track.title || undefined;
                x.artist = track.artist || undefined;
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
/** Play, pause, previous, next and jump for one player, with where it is now (moves along while playing). */
function usePlayerControls(p: Player, frame: () => HTMLIFrameElement | null) {
  const playing = p.state === 1 || p.state === 3;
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
      else if (p.state === null || p.state === -1) ctrl()?.play();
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
  return { playing, pos, dur, spotify, seek, toggle, previous, next };
}

function MiniPlayer({ p, frame }: { p: Player; frame: () => HTMLIFrameElement | null }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const meta = useSpotifyMeta(p.kind === "spotify" ? p.uri : undefined, p.kind === "spotify" ? p.src : undefined);
  const { playing, pos, dur, spotify, seek, toggle, previous, next } = usePlayerControls(p, frame);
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
            <span className="block truncate font-medium">{p.song || meta?.title || p.title}</span>
            {big && (p.artist || meta?.isSong) && (
              <span className="block truncate text-xs opacity-75">{p.artist || p.title}</span>
            )}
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
          <ProgressBar pos={pos} dur={dur} seek={seek} className="ml-1.5 min-w-0 flex-1" />
        </div>
      )}
    </div>
  );
}

// --- Song name and cover art ------------------------------------------------------------------

type SongMeta = { title: string | null; cover: string | null };
const songMeta = new Map<string, Promise<SongMeta | null>>();

/** spotify:track:… for a Spotify embed or page address (the playlist or album itself). */
export function spotifyUriOf(src: string | undefined) {
  const m =
    src && /open\.spotify\.com\/(?:embed\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/.exec(src);
  return m ? `spotify:${m[1]}:${m[2]}` : undefined;
}

/**
 * Name and cover through our server (/api/spotify-track). If that doesn't answer, ask Spotify's oEmbed
 * address straight from the browser.
 */
function lookupSong(uri: string): Promise<SongMeta | null> {
  let job = songMeta.get(uri);
  if (job) return job;
  const [, kind, id] = uri.split(":");
  const direct = () =>
    fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${kind}/${id}`)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { title?: string; thumbnail_url?: string } | null) =>
        d?.title ? { title: d.title, cover: d.thumbnail_url ?? null } : null,
      )
      .catch(() => null);
  job = fetch(`/api/spotify-track?uri=${encodeURIComponent(uri)}`)
    .then((r) => (r.ok ? (r.json() as Promise<SongMeta>) : null))
    .catch(() => null)
    .then((m) => (m?.title ? m : direct()));
  songMeta.set(uri, job);
  job.then((m) => !m && songMeta.delete(uri));
  return job;
}

/**
 * Name and cover of what a Spotify player plays: the song once Spotify says which one, otherwise the
 * playlist or album of the widget (cached for this visit).
 */
export function useSpotifyMeta(uri: string | undefined, src?: string) {
  const fallback = spotifyUriOf(src);
  const [got, setGot] = useState<Record<string, SongMeta>>({});
  useEffect(() => {
    let live = true;
    for (const u of [uri, fallback]) {
      if (!u) continue;
      lookupSong(u).then((m) => live && m && setGot((g) => (g[u] ? g : { ...g, [u]: m })));
    }
    return () => {
      live = false;
    };
  }, [uri, fallback]);
  const song = uri ? got[uri] : undefined;
  const list = fallback && fallback !== uri ? got[fallback] : undefined;
  return song || list
    ? { title: song?.title ?? list?.title ?? null, cover: song?.cover ?? list?.cover ?? null, isSong: !!song }
    : null;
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

/** Where the song is, as a bar you can click (or use the arrow keys on) to jump. */
function ProgressBar({
  pos,
  dur,
  seek,
  className = "",
  track = "bg-black/20",
  fill = "bg-accent-fg",
}: {
  pos: number;
  dur: number;
  seek: (sec: number) => void;
  className?: string;
  track?: string;
  fill?: string;
}) {
  return (
    <div className={className}>
      <div
        className={`relative h-1.5 rounded-full ${track} ${dur ? "cursor-pointer" : ""}`}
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
          className={`absolute inset-y-0 left-0 rounded-full ${fill}`}
          style={{ width: dur ? `${(pos / dur) * 100}%` : "0%" }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums opacity-80">
        <span>{dur ? clock(pos) : "–:––"}</span>
        <span>{dur ? clock(dur) : "–:––"}</span>
      </div>
    </div>
  );
}

// --- Themed Spotify widget styles ------------------------------------------------------------

export type ThemedSpotifyStyle = "bar" | "cover" | "vinyl";

/**
 * A Spotify widget drawn in the app's own colors instead of Spotify's player: the song's cover and name with
 * play/pause, previous, next and a progress bar. Spotify itself plays out of sight (the same player that
 * keeps going on other pages), so it works like the normal styles.
 */
export function ThemedSpotify({
  id,
  src,
  title,
  look,
  height,
}: {
  id: string;
  src: string;
  title: string;
  look: ThemedSpotifyStyle;
  height?: number;
}) {
  useVideoSlot(id, src, title, "spotify", true);
  const list = useSyncExternalStore(subscribe, getPlayers, () => NONE);
  const p: Player = list.find((x) => x.id === id) ?? { id, kind: "spotify", src, title, state: null };
  const { playing, pos, dur, toggle, previous, next, seek } = usePlayerControls(p, () => null);
  const meta = useSpotifyMeta(p.uri, src);
  const name = p.song || meta?.title || title;
  const sub = p.artist || (meta?.isSong ? title : t("Spotify"));
  // The controller exists once Spotify's player has loaded.
  const ready = p.state !== null || spotifyControllers.has(id);
  const cover = meta?.cover;

  const playBtn = (size: number, cls: string) => (
    <button
      className={`flex shrink-0 items-center justify-center rounded-full disabled:opacity-50 ${cls}`}
      style={{ width: size, height: size }}
      onClick={toggle}
      disabled={!ready}
      aria-label={playing ? t("Pause") : t("Play")}
      title={ready ? (playing ? t("Pause") : t("Play")) : t("Loading…")}
    >
      {playing ? (
        <Pause size={Math.round(size * 0.42)} fill="currentColor" />
      ) : (
        <Play size={Math.round(size * 0.42)} fill="currentColor" className="ml-0.5" />
      )}
    </button>
  );
  const back = (cls: string) => (
    <button className={cls} onClick={previous} disabled={!ready} aria-label={t("Previous")} title={t("Previous")}>
      <SkipBack size={16} fill="currentColor" />
    </button>
  );
  const fwd = (cls: string) => (
    <button className={cls} onClick={next} disabled={!ready || dur <= 1} aria-label={t("Next")} title={t("Next")}>
      <SkipForward size={16} fill="currentColor" />
    </button>
  );
  const art = (cls: string) =>
    cover ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={cover} alt="" className={`object-cover ${cls}`} />
    ) : (
      <div className={`flex items-center justify-center bg-hover text-accent ${cls}`}>
        <Music size={22} />
      </div>
    );
  const small = "flex h-9 w-9 items-center justify-center rounded-full hover:bg-hover disabled:opacity-40";

  if (look === "cover") {
    // The cover fills the widget; name and buttons sit on a dark fade at the bottom.
    const light = "flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40";
    return (
      <div className="relative overflow-hidden rounded-xl bg-black text-white" style={{ height: height ?? 300 }}>
        {art("absolute inset-0 h-full w-full")}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pt-10 pb-2.5">
          <div className="truncate font-semibold">{name}</div>
          <div className="truncate text-xs opacity-75">{sub}</div>
          <ProgressBar pos={pos} dur={dur} seek={seek} className="mt-2" track="bg-white/25" fill="bg-white" />
          <div className="mt-1 flex items-center justify-center gap-3">
            {back(light)}
            {playBtn(44, "bg-white text-black transition-transform hover:scale-105")}
            {fwd(light)}
          </div>
        </div>
      </div>
    );
  }

  if (look === "vinyl") {
    // A record that turns while it plays, with the cover as its label.
    return (
      <div className="card flex items-center gap-4 p-4">
        <div
          className="relative h-24 w-24 shrink-0 animate-spin rounded-full shadow-md"
          style={{
            background: "repeating-radial-gradient(circle, #161616 0 2px, #2a2a2a 2px 3px)",
            animationDuration: "4s",
            animationPlayState: playing ? "running" : "paused",
          }}
        >
          <div className="absolute inset-[30%] overflow-hidden rounded-full ring-2 ring-black/40">
            {art("h-full w-full")}
          </div>
          <div className="absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-bg" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{name}</div>
          <div className="truncate text-xs text-muted">{sub}</div>
          <ProgressBar pos={pos} dur={dur} seek={seek} className="mt-2" track="bg-line" fill="bg-accent" />
          <div className="mt-1 flex items-center gap-1">
            {back(small)}
            {playBtn(40, "bg-accent text-accent-fg hover:opacity-90")}
            {fwd(small)}
          </div>
        </div>
      </div>
    );
  }

  // "bar": one slim row in the theme's colors.
  return (
    <div className="card flex items-center gap-3 p-2.5">
      {art("h-12 w-12 shrink-0 rounded-lg")}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{name}</div>
        <ProgressBar pos={pos} dur={dur} seek={seek} className="mt-1" track="bg-line" fill="bg-accent" />
      </div>
      <div className="flex shrink-0 items-center">
        {back(small)}
        {playBtn(38, "bg-accent text-accent-fg hover:opacity-90")}
        {fwd(small)}
      </div>
    </div>
  );
}
