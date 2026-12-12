"use client";

/**
 * Keeps YouTube embeds playing while you move between pages.
 *
 * A page's widgets go away when you navigate, and an iframe that leaves the page (or moves in it)
 * reloads, so the video would stop. Instead, every YouTube player lives here, once, in the app shell,
 * which stays put across pages. An embed widget only leaves an empty slot; the player is laid over
 * that slot. When the slot is gone (another page) the player keeps running out of sight, and a small
 * bar in the corner shows what's playing, with pause and stop.
 *
 * We talk to the player through YouTube's iframe API messages (enablejsapi=1) to know if it's playing.
 */

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Music, Pause, Play, X } from "lucide-react";
import { useData } from "@/lib/data";
import type { WidgetConfigs } from "@/lib/types";

interface Player {
  /** Widget id. */
  id: string;
  src: string;
  title: string;
  /** YouTube player state: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. null = unknown. */
  state: number | null;
  /** Paused from the corner bar: keep the bar so you can press play again. */
  barPaused?: boolean;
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

/** Called by the embed widget: reserve a slot for this widget's YouTube player. */
export function useVideoSlot(id: string, src: string, title: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const existing = players.find((p) => p.id === id);
    if (!existing) players.push({ id, src, title, state: null });
    else if (existing.src !== src || existing.title !== title) {
      if (existing.src !== src) existing.state = null;
      existing.src = src;
      existing.title = title;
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
  }, [id, src, title]);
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
const command = (frame: HTMLIFrameElement | null, func: string) => post(frame, { event: "command", func, args: [] });

/** Lives in the app shell: renders every YouTube player and keeps it lined up with its slot. */
export function VideoHost() {
  const list = useSyncExternalStore(subscribe, getPlayers, () => NONE);
  const { widgets } = useData();
  const frames = useRef(new Map<string, HTMLIFrameElement>());

  // Forget players whose widget was deleted or is no longer a YouTube embed.
  useEffect(() => {
    const keep = players.filter((p) => {
      const w = widgets.find((x) => x.id === p.id);
      return w && w.type === "embed" && !!(w.config as WidgetConfigs["embed"]).url;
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
      let data: { event?: string; info?: { playerState?: number } | number };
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
      if (state === undefined) return;
      for (const [id, f] of frames.current) {
        if (f.contentWindow === e.source) {
          const p = players.find((x) => x.id === id);
          if (p && p.state !== state) {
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
          s.height = "180px";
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
      {list.map((p) => (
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
      ))}
      {background.length > 0 && (
        <div className="fixed bottom-4 left-4 z-40 flex flex-col gap-2 print:hidden">
          {background.map((p) => {
            const playing = p.state === 1 || p.state === 3;
            return (
              <div
                key={p.id}
                className="flex max-w-72 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-1 pl-3 text-sm shadow-lg"
              >
                <Music size={14} className={`shrink-0 ${playing ? "text-accent" : "text-muted"}`} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                <button
                  className="rounded-full p-1.5 hover:bg-hover"
                  onClick={() => {
                    p.barPaused = playing;
                    command(frames.current.get(p.id) ?? null, playing ? "pauseVideo" : "playVideo");
                  }}
                  aria-label={playing ? "Pause" : "Play"}
                  title={playing ? "Pause" : "Play"}
                >
                  {playing ? <Pause size={14} /> : <Play size={14} />}
                </button>
                <button
                  className="rounded-full p-1.5 text-muted hover:bg-hover"
                  onClick={() => {
                    players = players.filter((x) => x.id !== p.id);
                    emit();
                  }}
                  aria-label="Stop"
                  title="Stop"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
