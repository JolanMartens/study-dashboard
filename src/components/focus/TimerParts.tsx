"use client";

import { askConfirm } from "../Dialogs";
import { Check, Link2, Pause, Play, RotateCcw, SkipForward, Square, Trash2 } from "lucide-react";
import type { Course } from "@/lib/types";
import { formatHM, useTimer, useTimerPaused, type TimerMode } from "./TimerProvider";
import { t } from "@/lib/i18n";

/** Pomodoro / Stopwatch switch. The other one can't be picked while one is running, or in a study room. */
export function ModeSwitch({ size = "sm" }: { size?: "sm" | "lg" }) {
  const { mode, setMode, running, stopwatch, room } = useTimer();
  const busy: Record<TimerMode, boolean> = { pomodoro: running, stopwatch: stopwatch.running };
  return (
    <div
      className={`inline-flex p-0.5 ${size === "lg" ? "rounded-lg bg-hover text-sm" : "rounded-md border border-line text-xs"}`}
      role="tablist"
    >
      {(["pomodoro", "stopwatch"] as const).map((m) => {
        const other = m === "pomodoro" ? "stopwatch" : "pomodoro";
        const locked = mode !== m && (!!room || busy[other]);
        return (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            disabled={locked}
            title={
              !locked
                ? undefined
                : room
                  ? t("Picked when the room was made")
                  : t("Pause the {other} first", { other: other })
            }
            onClick={() => setMode(m)}
            className={`disabled:opacity-40 ${size === "lg" ? "rounded-md px-3 py-1" : "rounded px-2 py-0.5"} ${
              mode === m ? `font-medium ${size === "lg" ? "bg-surface shadow-sm" : "bg-hover"}` : "text-muted"
            }`}
          >
            {m === "pomodoro" ? t("Pomodoro") : t("Stopwatch")}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Start/pause plus skip and reset (Pomodoro) or save and discard (Stopwatch). In a study room these work for everyone, so
 * skipping and ending ask first. What you work on yourself is in the picker (RoomTask.tsx), never here. The floating
 * window (`compact`) can't show that question, so there it's only start and pause.
 */
export function TimerButtons({ big = false, compact = false }: { big?: boolean; compact?: boolean }) {
  const { mode, running, toggle, skip, restart, canRestart, stop, stopwatch, state, room } = useTimer();
  const paused = useTimerPaused();
  const icon = big ? 18 : 14;
  const isRunning = mode === "stopwatch" ? stopwatch.running : running;
  const startLabel = paused ? t("Resume") : t("Start");
  return (
    <div className={`flex ${big ? "gap-2" : "gap-1"}`}>
      <button
        className={`btn btn-primary flex-1 justify-center ${big ? "py-2.5 text-base" : ""} ${paused ? "pause-nudge" : ""}`}
        onClick={toggle}
      >
        {isRunning ? <Pause size={icon} /> : <Play size={icon} />}
        {isRunning ? t("Pause") : startLabel}
      </button>
      {room ? (
        !compact &&
        (mode === "pomodoro" ? (
          <button
            className={`btn ${big ? "px-3" : "px-2"}`}
            title={state.phase === "focus" ? t("Start the break for everyone") : t("Back to focus")}
            aria-label={state.phase === "focus" ? t("Start the break for everyone") : t("Back to focus")}
            onClick={skip}
          >
            <SkipForward size={icon} />
          </button>
        ) : (
          <button
            className={`btn text-danger ${big ? "px-3" : "px-2"}`}
            title={t("End the session for everyone")}
            aria-label={t("End the session for everyone")}
            disabled={stopwatch.elapsed === 0}
            onClick={stopwatch.finish}
          >
            <Square size={icon} />
          </button>
        ))
      ) : mode === "pomodoro" ? (
        <>
          <button className={`btn ${big ? "px-3" : "px-2"}`} title={t("Skip to next phase")} onClick={skip}>
            <SkipForward size={icon} />
          </button>
          {state.link && (
            <button
              className={`btn ${big ? "px-3" : "px-2"}`}
              title={t("Stop and save the time so far")}
              onClick={stop}
            >
              <Square size={icon} />
              {big && t(" Stop")}
            </button>
          )}
          {!compact && (
            <button
              className={`btn ${big ? "px-3" : "px-2"}`}
              title={t("Back to round 1 (your time so far is saved)")}
              aria-label={t("Back to round 1 (your time so far is saved)")}
              disabled={!canRestart}
              onClick={restart}
            >
              <RotateCcw size={icon} />
            </button>
          )}
        </>
      ) : (
        <>
          <button
            className={`btn ${big ? "px-3" : "px-2"}`}
            title={
              stopwatch.elapsed >= 60
                ? t("Stop and save {formatHM} as study time", { formatHM: formatHM(stopwatch.elapsed) })
                : t("Stop (less than a minute isn't saved)")
            }
            disabled={stopwatch.elapsed === 0}
            onClick={stopwatch.finish}
          >
            <Check size={icon} />
            {big && t(" Save")}
          </button>
          {!compact && (
            <button
              className={`btn ${big ? "px-3" : "px-2"}`}
              title={t("Throw this time away")}
              disabled={stopwatch.elapsed === 0}
              onClick={async () => {
                if (
                  stopwatch.elapsed < 300 ||
                  (await askConfirm(t("Throw away {formatHM}?", { formatHM: formatHM(stopwatch.elapsed) }), {
                    body: t("This time won't be saved to your stats."),
                    ok: t("Throw away"),
                    danger: true,
                  }))
                )
                  stopwatch.discard();
              }}
            >
              <Trash2 size={icon} />
            </button>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Which course the timer counts for. Started from the plan (play button in My Day), it shows
 * the chapter or lesson instead, locked until you stop. In a study room RoomTaskPicker takes its place.
 */
export function TimerCourse({ courses, className = "" }: { courses: Course[]; className?: string }) {
  const { state, setCourse } = useTimer();
  if (state.link)
    return (
      <div
        className={`flex min-w-0 items-center gap-1.5 rounded-md border border-accent bg-hover px-2 py-1 text-sm ${className}`}
        title={t("Started from your plan. Stop the timer to pick something else.")}
      >
        <Link2 size={13} className="shrink-0 text-accent" />
        <span className="min-w-0 truncate">{state.link.label}</span>
      </div>
    );
  return (
    <select
      className={`input py-1 text-sm ${className}`}
      value={state.courseId ?? ""}
      onChange={(e) => setCourse(e.target.value || null)}
    >
      <option value="">{t("No course")}</option>
      {courses.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
