"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Expand, Pause, PictureInPicture2, Play, SkipForward, X } from "lucide-react";
import { useData } from "@/lib/data";
import { PRIORITIES } from "@/lib/constants";
import { PHASE_LABEL, StopwatchRing, TimerRing, formatClock, useTimer } from "./TimerProvider";
import { ModeSwitch, TimerButtons, TimerCourse } from "./TimerParts";
import { AmbientMixer } from "./Ambient";
import { t } from "@/lib/i18n";

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
      window: Window | null;
    };
  }
}

/** Copies the page's styles and theme into the picture-in-picture window. */
function copyLook(target: Window) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const style = target.document.createElement("style");
      style.textContent = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join("\n");
      target.document.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = target.document.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        target.document.head.appendChild(link);
      }
    }
  }
  syncTheme(target);
}
function syncTheme(target: Window) {
  const from = document.documentElement;
  const to = target.document.documentElement;
  for (const k of ["theme", "mode", "font", "icons", "density"]) {
    if (from.dataset[k]) to.dataset[k] = from.dataset[k];
  }
  target.document.body.className = "font-sans";
  target.document.body.style.margin = "0";
}

/**
 * Focus mode (a calm full-screen view of the timer, sounds and what's next) and the
 * small floating timer window ("picture-in-picture") that stays on top of other apps.
 */
export function FocusLayer() {
  const { focusMode, setFocusMode } = useTimer();
  const { profile } = useData();
  const [pip, setPip] = useState<Window | null>(null);

  const openPip = async () => {
    if (!window.documentPictureInPicture) return;
    if (pip) return pip.focus();
    const win = await window.documentPictureInPicture.requestWindow({
      width: 280,
      height: 300,
    });
    copyLook(win);
    win.document.title = t("Focus timer");
    win.addEventListener("pagehide", () => setPip(null));
    setPip(win);
  };

  // Keep the floating window in the same theme when you switch themes.
  useEffect(() => {
    if (pip) syncTheme(pip);
  }, [pip, profile?.theme, profile?.font, profile?.density]);

  // Esc leaves focus mode.
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-modal-open]")) setFocusMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, setFocusMode]);

  return (
    <>
      {focusMode && <FocusOverlay onPip={openPip} pipOpen={!!pip} onClose={() => setFocusMode(false)} />}
      {pip && createPortal(<PipTimer />, pip.document.body)}
    </>
  );
}

function FocusOverlay({ onPip, pipOpen, onClose }: { onPip: () => void; pipOpen: boolean; onClose: () => void }) {
  const { tasks, activeTerm, coursesForTerm, courses } = useData();
  const { state, rounds, mode, room } = useTimer();
  const termCourses = coursesForTerm(activeTerm);
  const pipSupported = typeof window !== "undefined" && !!window.documentPictureInPicture;
  const fullscreenSupported = typeof document !== "undefined" && !!document.documentElement.requestFullscreen;
  const rank = (p: string) => PRIORITIES.findIndex((x) => x.id === p);
  const upNext = tasks
    .filter((t) => t.status !== "done" && (!state.courseId || t.course_id === state.courseId))
    .sort(
      (a, b) =>
        (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) ||
        rank(a.priority) - rank(b.priority) ||
        (a.due_date ?? "9").localeCompare(b.due_date ?? "9"),
    )
    .slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg" role="dialog" aria-label={t("Focus mode")}>
      <div className="absolute right-4 top-4 flex gap-1">
        <button
          className={`btn ${pipSupported ? "" : "hidden sm:inline-flex"}`}
          title={pipSupported ? t("Keep a small timer on top of other windows") : t("Works in Chrome and Edge")}
          disabled={!pipSupported}
          onClick={onPip}
        >
          <PictureInPicture2 size={15} /> {pipOpen ? t("Timer popped out") : t("Pop out timer")}
        </button>
        {/* iPhones have no full screen for web pages */}
        {fullscreenSupported && (
          <button
            className="btn"
            title={t("Full screen")}
            onClick={() =>
              document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
            }
          >
            <Expand size={15} />
          </button>
        )}
        <button className="btn" onClick={onClose} title={t("Leave focus mode (Esc)")}>
          <X size={15} /> {t("Exit")}
        </button>
      </div>

      <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center gap-8 px-6 py-20">
        <div className="flex flex-col items-center gap-3 text-center">
          <ModeSwitch size="lg" />
          <div className="text-sm font-medium uppercase tracking-wider text-muted">
            {room
              ? t("Study room · {name} · {v}", {
                  name: room.name,
                  v: mode === "stopwatch" ? t("Free timer") : state.phase === "focus" ? t("Focus") : t("Break"),
                })
              : mode === "stopwatch"
                ? t("Free study")
                : t("{v} · round {v2}/{rounds}", {
                    v: PHASE_LABEL[state.phase],
                    v2: (state.round % rounds) + (state.phase === "focus" ? 1 : 0) || rounds,
                    rounds: rounds,
                  })}
          </div>
        </div>
        {mode === "stopwatch" ? <StopwatchRing size={300} stroke={14} /> : <TimerRing size={300} stroke={14} />}
        <div className="flex w-full max-w-sm flex-col gap-2">
          <TimerCourse courses={termCourses} className="justify-center text-center" />
          <TimerButtons big />
        </div>

        <div className="grid w-full gap-4 sm:grid-cols-2">
          <div className="card p-4">
            <h3 className="mb-3 text-sm font-semibold">{t("Sounds")}</h3>
            <AmbientMixer />
          </div>
          <div className="card p-4">
            <h3 className="mb-3 text-sm font-semibold">{t("Up next")}</h3>
            {upNext.length === 0 ? (
              <p className="text-sm text-muted">
                {t("Nothing open{v}. 🎉", { v: state.courseId ? t(" for this course") : "" })}
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5 text-sm">
                {upNext.map((t) => (
                  <li key={t.id} className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        background: t.status === "active" ? "var(--st-active)" : "var(--muted)",
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    {!state.courseId && t.course_id && (
                      <span className="truncate text-xs text-muted">
                        {courses.find((c) => c.id === t.course_id)?.name}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** What the small floating window shows. */
function PipTimer() {
  const { state, running, toggle, skip, left, mode, room } = useTimer();
  const { courses } = useData();
  const course = courses.find((c) => c.id === state.courseId);
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-bg p-3 text-text">
      <div className="text-xs font-medium uppercase tracking-wider text-muted">
        {room ? t("Study room · ") : ""}
        {mode === "stopwatch"
          ? t("Free study")
          : room && state.phase !== "focus"
            ? t("Break")
            : PHASE_LABEL[state.phase]}
        {course ? ` · ${course.name}` : ""}
      </div>
      {mode === "stopwatch" ? <StopwatchRing size={170} stroke={11} /> : <TimerRing size={170} stroke={11} />}
      <div className="flex gap-2">
        {mode === "stopwatch" ? (
          <TimerButtons compact />
        ) : (
          <>
            <button className="btn btn-primary px-4" onClick={toggle} title={formatClock(left)}>
              {running ? <Pause size={16} /> : <Play size={16} />}
              {running ? t("Pause") : t("Start")}
            </button>
            <button className="btn px-2.5" title={t("Skip")} onClick={skip}>
              <SkipForward size={15} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
