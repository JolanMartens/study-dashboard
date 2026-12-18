"use client";

import { Play, Square, Timer, Watch } from "lucide-react";
import { MenuItem, Popover } from "../ui";
import type { SessionLink } from "@/lib/types";
import { useTimer } from "./TimerProvider";
import { t } from "@/lib/i18n";

/**
 * Starts the timer for this block or task. Time from a block with a chapter or lesson counts for it in Stats.
 * While it runs, the button turns into a live stop button (stop saves the time).
 */
export function PlayButton({ link }: { link: SessionLink }) {
  const { state, running, stopwatch, mode, startLinked, stop, settings, room } = useTimer();
  const live = state.link?.itemId === link.itemId;
  if (live) {
    const ticking = mode === "stopwatch" ? stopwatch.running : running;
    return (
      <button
        onClick={stop}
        className="flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium text-white"
        style={{ background: "var(--accent)" }}
        title={t("Stop and save the time")}
      >
        <span className={`h-1.5 w-1.5 rounded-full bg-white ${ticking ? "animate-pulse" : "opacity-60"}`} />
        <Square size={11} fill="currentColor" />
      </button>
    );
  }
  // In a study room there's one timer (the room's): just work on this there.
  if (room)
    return (
      <button
        onClick={() => startLinked(link)}
        className="icon-btn text-muted hover:text-accent"
        title={t("Work on this in your study room; the room's time counts for it")}
        aria-label={t("Work on this in the study room")}
      >
        <Play size={14} />
      </button>
    );
  // Asks which timer: a Pomodoro focus block or a stopwatch that counts up.
  return (
    <Popover
      width={210}
      align="right"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className="icon-btn text-muted hover:text-accent"
          title={
            link.chapterId || link.lessonId
              ? t("Start the timer; the time counts for this chapter or lesson")
              : t("Start the timer for this")
          }
          aria-label={t("Start the timer")}
        >
          <Play size={14} />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-2 pb-1 pt-0.5 text-xs text-muted">{t("Start with")}</div>
          <MenuItem
            active={mode === "pomodoro"}
            onClick={() => {
              close();
              startLinked(link, "pomodoro");
            }}
          >
            <Timer size={14} /> {t("Pomodoro")}
            <span className="ml-auto text-xs text-muted">{t("{focus} min", { focus: settings.focus })}</span>
          </MenuItem>
          <MenuItem
            active={mode === "stopwatch"}
            onClick={() => {
              close();
              startLinked(link, "stopwatch");
            }}
          >
            <Watch size={14} /> {t("Stopwatch")}
            <span className="ml-auto text-xs text-muted">{t("counts up")}</span>
          </MenuItem>
        </>
      )}
    </Popover>
  );
}
