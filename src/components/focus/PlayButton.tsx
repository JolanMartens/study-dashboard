"use client";

import { Play, Square } from "lucide-react";
import type { SessionLink } from "@/lib/types";
import { useTimer } from "./TimerProvider";

/**
 * Starts the timer for this block or task. Time from a block with a chapter or lesson counts for it in Stats.
 * While it runs, the button turns into a live stop button (stop saves the time).
 */
export function PlayButton({ link }: { link: SessionLink }) {
  const { state, running, stopwatch, mode, startLinked, stop } = useTimer();
  const live = state.link?.itemId === link.itemId;
  if (live) {
    const ticking = mode === "stopwatch" ? stopwatch.running : running;
    return (
      <button
        onClick={stop}
        className="flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium text-white"
        style={{ background: "var(--accent)" }}
        title="Stop and save the time"
      >
        <span className={`h-1.5 w-1.5 rounded-full bg-white ${ticking ? "animate-pulse" : "opacity-60"}`} />
        <Square size={11} fill="currentColor" />
      </button>
    );
  }
  return (
    <button
      onClick={() => startLinked(link)}
      className="icon-btn text-muted hover:text-accent"
      title={
        link.chapterId || link.lessonId
          ? "Start the timer; the time counts for this chapter or lesson"
          : "Start the timer for this"
      }
      aria-label="Start the timer"
    >
      <Play size={14} />
    </button>
  );
}
