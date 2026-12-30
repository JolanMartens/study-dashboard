"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { Expand, Pause, PictureInPicture2, Play, SkipForward, Users, X } from "lucide-react";
import { useData } from "@/lib/data";
import { PHASE_LABEL, StopwatchRing, TimerRing, formatClock, useTimer, useTimerPaused } from "./TimerProvider";
import { ModeSwitch, TimerButtons } from "./TimerParts";
import { Poster, SoloButtons } from "./Poster";
import { TimelineCard } from "./Timeline";
import { RoomButtons, RoomFaces } from "../social/RoomPoster";
import { RoomSettingsButton } from "../social/RoomLook";

import { t } from "@/lib/i18n";

// Every widget comes along with this, so it only loads when you open focus mode. The timeline shows right away.
const FocusPanel = dynamic(() => import("./FocusPanel"), { ssr: false, loading: () => <TimelineCard /> });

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
      if (e.key === "Escape" && !document.querySelector("[data-modal-open],[data-popover-panel]")) setFocusMode(false);
    };
    // Before the window or menu that's open handles it (capture), or it would be gone already when we look for it.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [focusMode, setFocusMode]);

  return (
    <>
      {focusMode && <FocusOverlay onPip={openPip} pipOpen={!!pip} onClose={() => setFocusMode(false)} />}
      {pip && createPortal(<PipTimer />, pip.document.body)}
    </>
  );
}

function FocusOverlay({ onPip, pipOpen, onClose }: { onPip: () => void; pipOpen: boolean; onClose: () => void }) {
  const { room } = useTimer();
  const pipSupported = typeof window !== "undefined" && !!window.documentPictureInPicture;
  const fullscreenSupported = typeof document !== "undefined" && !!document.documentElement.requestFullscreen;

  // Leaving focus mode takes the browser out of full screen too.
  useEffect(
    () => () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
    [],
  );

  return (
    <div
      data-focus-mode
      className="fixed inset-0 z-[45] overflow-y-auto bg-bg text-text"
      role="dialog"
      aria-label={room ? t("Study room focus mode") : t("Focus mode")}
    >
      {/* Side by side it's exactly as tall as the screen: the timer stays put and only the widgets scroll. Stacked
          (phones, small windows) the whole view scrolls. */}
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-5 p-4 sm:p-6 split:h-full">
        <div className="flex flex-wrap items-center gap-2">
          {room ? (
            <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold">
              <Users size={18} className="shrink-0" /> <span className="truncate">{room.name}</span>
            </h2>
          ) : (
            <ModeSwitch size="lg" />
          )}
          <div className="ml-auto flex items-center gap-1">
            {room && <RoomFaces />}
            <RoomSettingsButton focus />
            <button
              className={`btn h-9 ${pipSupported ? "" : "hidden sm:inline-flex"}`}
              title={pipSupported ? t("Keep a small timer on top of other windows") : t("Works in Chrome and Edge")}
              disabled={!pipSupported}
              onClick={onPip}
            >
              <PictureInPicture2 size={15} />
              <span className="hidden sm:inline">{pipOpen ? t("Timer popped out") : t("Pop out timer")}</span>
            </button>
            {/* iPhones have no full screen for web pages */}
            {fullscreenSupported && (
              <button
                className="btn h-9"
                title={t("Full screen")}
                onClick={() =>
                  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                }
              >
                <Expand size={15} />
              </button>
            )}
            <button className="btn h-9" onClick={onClose} title={t("Leave focus mode (Esc)")}>
              <X size={15} /> {t("Exit")}
            </button>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-[minmax(0,1fr)] gap-6 split:min-h-0 split:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] split:grid-rows-[minmax(0,1fr)] split:gap-8">
          <div className="grid">
            <Poster big>{room ? <RoomButtons /> : <SoloButtons />}</Poster>
          </div>
          {/* The scroll area reaches into the page's padding: room for the scrollbar and for card shadows, and the
              widgets run on to the bottom of the screen. */}
          <div className="min-w-0 split:-mt-2 split:-mr-6 split:-mb-6 split:-ml-3 split:overflow-y-auto split:overscroll-contain split:pt-2 split:pr-3 split:pb-6 split:pl-3 split:[scrollbar-gutter:stable] split:[scrollbar-width:thin]">
            <div className="flex flex-col gap-6">
              <FocusPanel />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What the small floating window shows. */
function PipTimer() {
  const { state, running, toggle, skip, left, mode, room } = useTimer();
  const paused = useTimerPaused();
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
            <button
              className={`btn btn-primary px-4 ${paused ? "pause-nudge" : ""}`}
              onClick={toggle}
              title={formatClock(left)}
            >
              {running ? <Pause size={16} /> : <Play size={16} />}
              {running ? t("Pause") : paused ? t("Resume") : t("Start")}
            </button>
            {/* Skipping a room's focus block asks first, and this window can't show that question. */}
            {!(room && state.phase === "focus") && (
              <button className="btn px-2.5" title={t("Skip")} onClick={skip}>
                <SkipForward size={15} />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
