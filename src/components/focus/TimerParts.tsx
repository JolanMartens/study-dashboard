"use client";

import { askConfirm } from "../Dialogs";
import { Check, Pause, Play, RotateCcw, SkipForward, Trash2 } from "lucide-react";
import { formatHM, useTimer, type TimerMode } from "./TimerProvider";

/** Pomodoro / Stopwatch switch. The other one can't be picked while one is running. */
export function ModeSwitch({ size = "sm" }: { size?: "sm" | "lg" }) {
  const { mode, setMode, running, stopwatch } = useTimer();
  const busy: Record<TimerMode, boolean> = { pomodoro: running, stopwatch: stopwatch.running };
  return (
    <div
      className={`inline-flex rounded-md border border-line p-0.5 ${size === "lg" ? "text-sm" : "text-xs"}`}
      role="tablist"
    >
      {(["pomodoro", "stopwatch"] as const).map((m) => {
        const other = m === "pomodoro" ? "stopwatch" : "pomodoro";
        const locked = mode !== m && busy[other];
        return (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            disabled={locked}
            title={locked ? `Pause the ${other} first` : undefined}
            onClick={() => setMode(m)}
            className={`rounded px-2 py-0.5 disabled:opacity-40 ${mode === m ? "bg-hover font-medium" : "text-muted"}`}
          >
            {m === "pomodoro" ? "Pomodoro" : "Stopwatch"}
          </button>
        );
      })}
    </div>
  );
}

/** Start/pause plus skip and reset (Pomodoro) or save and discard (Stopwatch). */
export function TimerButtons({ big = false, compact = false }: { big?: boolean; compact?: boolean }) {
  const { mode, running, toggle, skip, reset, stopwatch } = useTimer();
  const icon = big ? 18 : 14;
  const isRunning = mode === "stopwatch" ? stopwatch.running : running;
  const startLabel = mode === "stopwatch" && stopwatch.elapsed > 0 && !isRunning ? "Resume" : "Start";
  return (
    <div className={`flex ${big ? "gap-2" : "gap-1"}`}>
      <button className={`btn btn-primary flex-1 justify-center ${big ? "py-2.5 text-base" : ""}`} onClick={toggle}>
        {isRunning ? <Pause size={icon} /> : <Play size={icon} />}
        {isRunning ? "Pause" : startLabel}
      </button>
      {mode === "pomodoro" ? (
        <>
          <button className={`btn ${big ? "px-3" : "px-2"}`} title="Skip to next phase" onClick={skip}>
            <SkipForward size={icon} />
          </button>
          {!compact && (
            <button className={`btn ${big ? "px-3" : "px-2"}`} title="Reset" onClick={reset}>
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
                ? `Stop and save ${formatHM(stopwatch.elapsed)} as study time`
                : "Stop (less than a minute isn't saved)"
            }
            disabled={stopwatch.elapsed === 0}
            onClick={stopwatch.finish}
          >
            <Check size={icon} />
            {big && " Save"}
          </button>
          {!compact && (
            <button
              className={`btn ${big ? "px-3" : "px-2"}`}
              title="Throw this time away"
              disabled={stopwatch.elapsed === 0}
              onClick={async () => {
                if (
                  stopwatch.elapsed < 300 ||
                  (await askConfirm(`Throw away ${formatHM(stopwatch.elapsed)}?`, {
                    body: "This time won't be saved to your stats.",
                    ok: "Throw away",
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
