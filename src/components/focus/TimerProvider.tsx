"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useData } from "@/lib/data";
import type { SessionLink, WidgetConfigs } from "@/lib/types";
import { useSaveBreak, useSaveSession } from "./SessionReview";
import { todayISO } from "@/lib/dates";
import { addStretch, type DayTime } from "@/lib/dayTime";
import { LIVE_MAX_MS } from "@/lib/presence";
import { onSharedChange, readShared } from "@/lib/tabStore";
import { t } from "@/lib/i18n";
import { PauseFace, PauseRipple } from "./Paused";
import { readDone, useItemStatus, type RoomDone, type RoomTask, type TaskFlow } from "./taskFlow";

/**
 * The focus (Pomodoro) timer lives here, above every page, so the widget,
 * focus mode, the picture-in-picture window and the command palette all
 * share one timer. Its settings come from the first focus timer widget.
 */

export type Phase = "focus" | "short" | "long";
export interface TimerState {
  phase: Phase;
  endsAt: number | null; // running when set
  remaining: number; // seconds left while paused
  round: number; // finished focus rounds in this cycle
  courseId: string | null;
  startedAt: number | null; // start of the current focus block (for partial sessions)
  /** Started from a planned block (play button in My Day): the course is locked until you stop. */
  link?: SessionLink | null;
  /** The current focus block's length (s): its studied time is this minus what's left, so pauses don't count. */
  len?: number;
  /** Ms of the current focus block already saved (you switched to something else halfway). */
  saved?: number;
  /** The days the unsaved time was studied on, up to the last pause. */
  days?: DayTime[];
  /** When you last switched halfway (ms): time before that is saved. */
  cutAt?: number;
  /** Ms already saved for the link, over blocks: the timeline shows this plus what isn't saved yet. */
  linkMs?: number;
  /** On your own break since (ms): the block is paused and a break clock runs. */
  awayAt?: number | null;
  /** When the break you're on (phase short or long) was started (ms). */
  breakAt?: number | null;
}
export const PHASE_LABEL: Record<Phase, string> = {
  focus: t("Focus"),
  short: t("Short break"),
  long: t("Long break"),
};
const STORE = "pomodoro-state";
export const TOGGLE_TIMER_EVENT = "pomodoro:toggle";
export const FOCUS_MODE_EVENT = "focus-mode:toggle";

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.15, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {}
}

export type TimerMode = "pomodoro" | "stopwatch";
/** Free study: counts up until you stop it. */
interface StopwatchState {
  startedAt: number | null; // running when set
  acc: number; // ms counted before the last start
  saved?: number; // ms already saved (you switched to something else halfway)
  days?: DayTime[]; // the days the unsaved time was studied on, up to the last pause
  cutAt?: number; // when you last switched halfway: time before that is saved
  awayAt?: number | null; // on a break since
}
const SW_STORE = "stopwatch-state";
const MODE_STORE = "timer-mode";
/** What you finished today with your own timer (the timeline in focus mode). */
const DONE_STORE = "solo-done";

/** Ms the stopwatch reads. */
const swTotal = (s: StopwatchState) => s.acc + (s.startedAt ? Math.max(0, Date.now() - s.startedAt) : 0);
/** Ms of the current focus block that aren't saved yet. */
function blockUnsaved(s: TimerState) {
  if (s.phase !== "focus" || !s.startedAt) return 0;
  const left = s.endsAt ? Math.max(0, s.endsAt - Date.now()) : s.remaining * 1000;
  return Math.max(0, (s.len ?? 0) * 1000 - left - (s.saved ?? 0));
}

/** The unsaved time's running stretch began here: when it was started, or when you switched halfway. */
const swSince = (s: StopwatchState) => Math.max(s.startedAt ?? 0, s.cutAt ?? 0);
const blockSince = (s: TimerState) => Math.max((s.endsAt ?? 0) - s.remaining * 1000, s.cutAt ?? 0);
/** The unsaved time per day, up to now. */
const swDays = (s: StopwatchState) => (s.startedAt ? addStretch(s.days, swSince(s), Date.now()) : s.days);
const blockDays = (s: TimerState) =>
  s.endsAt ? addStretch(s.days, blockSince(s), Math.min(Date.now(), s.endsAt)) : s.days;
/** For friends: only how much per day. */
const liveDays = (days?: DayTime[]) => ({ days: (days ?? []).map(({ date, ms }) => ({ date, ms })) });

interface StopwatchApi {
  elapsed: number; // seconds
  running: boolean;
  start: () => void;
  pause: () => void;
  /** Saves the time as a study session and starts from zero. */
  finish: () => void;
  /** Throws the time away. */
  discard: () => void;
}

export interface TimerApi {
  /** Pomodoro or free-study stopwatch (both keep their own state). */
  mode: TimerMode;
  setMode: (m: TimerMode) => void;
  stopwatch: StopwatchApi;
  state: TimerState;
  running: boolean;
  left: number; // seconds
  total: number; // seconds in this phase
  rounds: number;
  settings: Required<WidgetConfigs["pomodoro"]>;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  /** Pomodoro from the top: saves the focus time so far and goes back to round 1. */
  restart: () => void;
  /** False when Pomodoro already sits untouched at round 1. */
  canRestart: boolean;
  skip: () => void;
  setCourse: (id: string | null) => void;
  /** Starts the timer (in the current mode) for a planned chapter, lesson or task. */
  startLinked: (link: SessionLink, as?: TimerMode) => void;
  /** Stops and saves: the focus time so far, or the stopwatch. Also ends the link. */
  stop: () => void;
  focusMode: boolean;
  setFocusMode: (on: boolean) => void;
  /**
   * Set while you're in a study room: then every timer (widgets, focus mode, the floating window, the top bar,
   * shortcuts) shows and runs the room's shared timer, so your own timer can't count the same time twice.
   */
  room: { name: string } | null;
  /** Stops and saves both your own timers (Pomodoro and stopwatch). */
  stopAll: () => void;
  /** What you're working on under this timer, and what you finished (in a study room: the room's). */
  flow: TaskFlow;
}

const Ctx = createContext<TimerApi | null>(null);
/** The study room puts its own timer in here for everything inside it (see Room.tsx). */
export const TimerContext = Ctx;
/** While in a study room, the keyboard shortcut toggles the room's timer instead. */
export const timerOverride: { current: { toggle: () => void } | null } = { current: null };

export function useTimer() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTimer must be used inside <TimerProvider>");
  return v;
}

/** Stopped halfway: not one that still has to start, and not your own break (that has its own look). */
export function useTimerPaused() {
  const { mode, stopwatch, state, running, left, total, room, flow } = useTimer();
  if (flow.away) return false;
  if (mode === "stopwatch") return !stopwatch.running && stopwatch.elapsed > 0;
  if (running) return false;
  return room ? left < total : state.phase === "focus" ? !!state.startedAt : !!state.breakAt;
}

/**
 * The focus timer's lengths, in one place. They live on your focus timer widget (so older versions of the
 * app keep reading them), or in your profile when you have no such widget. Changing them updates every
 * focus timer widget you have (dashboard and My Day), so they can never disagree.
 */
export function useTimerSettings() {
  const { widgets, profile, update, setProfile } = useData();
  const timers = widgets.filter((w) => w.type === "pomodoro");
  const cfg = ((timers[0]?.config as WidgetConfigs["pomodoro"] | undefined) ??
    profile?.timer ??
    {}) as WidgetConfigs["pomodoro"];
  const set = (patch: Partial<WidgetConfigs["pomodoro"]>) => {
    const next = { ...cfg, ...patch };
    if (timers.length) timers.forEach((w) => update("widgets", w.id, { config: { ...w.config, ...patch } }));
    else setProfile({ timer: next });
  };
  return [cfg, set] as const;
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { setStudying, setLive, tasks, chapters, lessons } = useData();
  const { tickOff, restore } = useItemStatus();
  const saveSession = useSaveSession();
  const saveBreak = useSaveBreak();
  const [cfg] = useTimerSettings();
  const settings = useMemo(
    () => ({
      focus: cfg.focus ?? 25,
      short: cfg.short ?? 5,
      long: cfg.long ?? 15,
      rounds: cfg.rounds ?? 4,
      sound: cfg.sound !== false,
    }),
    [cfg.focus, cfg.short, cfg.long, cfg.rounds, cfg.sound],
  );
  const minutesFor = useCallback(
    (p: Phase) => (p === "focus" ? settings.focus : p === "short" ? settings.short : settings.long),
    [settings],
  );

  const [state, setState] = useState<TimerState>(() => {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) {
        const s: TimerState = JSON.parse(saved);
        // A block started before blocks remembered their length.
        return s.startedAt && !s.len ? { ...s, len: settings.focus * 60 } : s;
      }
    } catch {}
    return {
      phase: "focus",
      endsAt: null,
      remaining: 25 * 60,
      round: 0,
      courseId: null,
      startedAt: null,
    };
  });
  const [now, setNow] = useState(() => Date.now());
  const [focusMode, setFocusMode] = useState(false);
  const [mode, setModeState] = useState<TimerMode>(() => {
    try {
      return localStorage.getItem(MODE_STORE) === "stopwatch" ? "stopwatch" : "pomodoro";
    } catch {
      return "pomodoro";
    }
  });
  const setMode = useCallback((m: TimerMode) => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_STORE, m);
    } catch {}
  }, []);
  const [sw, setSw] = useState<StopwatchState>(() => {
    try {
      const saved = localStorage.getItem(SW_STORE);
      if (saved) return JSON.parse(saved);
    } catch {}
    return { startedAt: null, acc: 0 };
  });
  const swRef = useRef(sw);
  useEffect(() => {
    swRef.current = sw;
    localStorage.setItem(SW_STORE, JSON.stringify(sw));
  }, [sw]);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    localStorage.setItem(STORE, JSON.stringify(state));
  }, [state]);

  // Your timer is one timer: other windows of the app follow what you do in this one.
  useEffect(
    () =>
      onSharedChange([STORE, SW_STORE, MODE_STORE], (key) => {
        if (key === STORE) setState((s) => readShared(STORE, s));
        else if (key === SW_STORE) setSw((s) => readShared(SW_STORE, s));
        else setModeState(localStorage.getItem(MODE_STORE) === "stopwatch" ? "stopwatch" : "pomodoro");
      }),
    [],
  );

  // What's on the clock but not saved yet, so the leaderboard moves while you study.
  useEffect(() => {
    const s = state;
    const len = (s.len ?? 0) * 1000;
    setLive(
      "pomodoro",
      s.phase !== "focus" || !s.startedAt
        ? null
        : s.endsAt
          ? {
              ms: len - (s.endsAt - blockSince(s)) - (s.saved ?? 0),
              since: blockSince(s),
              until: s.endsAt,
              ...(s.days && liveDays(s.days)),
            }
          : {
              ms: len - s.remaining * 1000 - (s.saved ?? 0),
              since: null,
              until: null,
              ...(s.days && liveDays(s.days)),
            },
    );
  }, [state, setLive]);
  useEffect(() => {
    setLive("stopwatch", {
      ms: sw.acc + (sw.startedAt ? swSince(sw) - sw.startedAt : 0) - (sw.saved ?? 0),
      ...(sw.days && liveDays(sw.days)),
      since: sw.startedAt && swSince(sw),
      until: sw.startedAt && sw.startedAt + LIVE_MAX_MS,
    });
  }, [sw, setLive]);

  const running = state.endsAt !== null;
  const left = running ? Math.max(0, Math.round((state.endsAt! - now) / 1000)) : state.remaining;

  /** Whatever break you're on in this state ends now: keep it for the recaps. */
  const endBreaks = useCallback(
    (s: TimerState) => {
      const now = Date.now();
      if (s.awayAt) saveBreak(s.awayAt, now);
      if (s.phase === "focus") return;
      // A break that was already running before breaks were remembered: from what was left when it started.
      const from = s.breakAt ?? (s.endsAt && s.endsAt - s.remaining * 1000);
      if (from) saveBreak(from, s.endsAt ? Math.min(now, s.endsAt) : now);
    },
    [saveBreak],
  );

  const finishPhase = useCallback(
    (s: TimerState, completed: boolean): TimerState => {
      if (s.phase === "focus") {
        const ms = blockUnsaved(s);
        if (ms >= 60000)
          saveSession(
            Math.round(ms / 60000),
            s.courseId,
            "pomodoro",
            s.link,
            blockDays(s),
            `focus:${s.startedAt}:${s.saved ?? 0}`,
          );
        if (s.awayAt) saveBreak(s.awayAt, Date.now());
        setStudying(null);
        const round = completed ? s.round + 1 : s.round;
        const next: Phase = completed ? (round % settings.rounds === 0 ? "long" : "short") : "focus";
        return {
          ...s,
          phase: next,
          endsAt: null,
          remaining: minutesFor(next) * 60,
          round,
          startedAt: null,
          saved: 0,
          days: undefined,
          cutAt: undefined,
          linkMs: (s.linkMs ?? 0) + ms,
          awayAt: null,
        };
      }
      endBreaks(s);
      return {
        ...s,
        breakAt: null,
        phase: "focus",
        endsAt: null,
        remaining: minutesFor("focus") * 60,
        startedAt: null,
        saved: 0,
        days: undefined,
        cutAt: undefined,
      };
    },
    [saveSession, saveBreak, endBreaks, setStudying, minutesFor, settings.rounds],
  );

  // Tick, and finish the phase when time is up.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setNow(Date.now());
      const s = stateRef.current;
      if (s.endsAt && Date.now() >= s.endsAt) {
        if (settings.sound) beep();
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          const xmas = document.documentElement.dataset.theme?.startsWith("christmas");
          new Notification(
            s.phase === "focus"
              ? xmas
                ? t("Focus done 🎄 Grab a cookie and take a break!")
                : t("Focus done. Take a break!")
              : xmas
                ? t("Break's over ⛄ Back to it!")
                : t("Break's over. Back to it!"),
          );
        }
        setState(finishPhase(s, true));
      }
    }, 500);
    return () => clearInterval(id);
  }, [running, finishPhase, settings.sound]);

  // When the durations change and the timer is sitting untouched at the start of a phase, show the new length.
  const phaseLen = minutesFor(state.phase) * 60;
  const [prevLen, setPrevLen] = useState(phaseLen);
  if (prevLen !== phaseLen) {
    setPrevLen(phaseLen);
    if (state.endsAt === null && state.remaining === prevLen) setState({ ...state, remaining: phaseLen });
  }

  const start = useCallback(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
    if (!stateRef.current.endsAt && stateRef.current.awayAt) saveBreak(stateRef.current.awayAt, Date.now());
    setState((s) => {
      if (s.endsAt) return s;
      const endsAt = Date.now() + s.remaining * 1000;
      // Friends see how long you've been studying: a resumed block counts the minutes before the pause.
      if (s.phase === "focus")
        setStudying({
          courseId: s.courseId,
          until: new Date(endsAt),
          since: new Date(Date.now() - Math.max(0, minutesFor("focus") * 60 - s.remaining) * 1000),
        });
      return {
        ...s,
        endsAt,
        startedAt: s.phase === "focus" ? (s.startedAt ?? Date.now()) : null,
        breakAt: s.phase === "focus" ? null : (s.breakAt ?? Date.now()),
        // A fresh block starts at its full length.
        ...(s.startedAt ? {} : { len: s.remaining, saved: 0, days: undefined, cutAt: undefined }),
        awayAt: null,
      };
    });
    setNow(Date.now());
  }, [setStudying, minutesFor, saveBreak]);

  const pause = useCallback(() => {
    setStudying(null);
    setState((s) =>
      s.endsAt
        ? {
            ...s,
            endsAt: null,
            days: blockDays(s),
            remaining: Math.max(0, Math.round((s.endsAt - Date.now()) / 1000)),
          }
        : s,
    );
  }, [setStudying]);

  // ---------- Stopwatch ----------
  const swRunning = sw.startedAt !== null;
  const swElapsed = Math.floor((sw.acc + (sw.startedAt ? Math.max(0, now - sw.startedAt) : 0)) / 1000);
  // On a break nothing else ticks, but the break clock does.
  const awayAt = (mode === "stopwatch" ? sw.awayAt : state.awayAt) ?? null;
  useEffect(() => {
    if (!swRunning && !awayAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [swRunning, awayAt]);
  const swStart = useCallback(() => {
    if (swRef.current.startedAt) return;
    const t = Date.now();
    if (swRef.current.awayAt) saveBreak(swRef.current.awayAt, t);
    setSw((s) => ({ ...s, startedAt: t, awayAt: null }));
    setNow(t);
    // Friends see you studying; refreshed when you pause or stop.
    setStudying({
      courseId: stateRef.current.courseId,
      until: new Date(t + 4 * 3600000),
      since: new Date(t - swRef.current.acc),
    });
  }, [setStudying, saveBreak]);
  const swPause = useCallback(() => {
    const s = swRef.current;
    if (!s.startedAt) return;
    setSw({ ...s, startedAt: null, acc: s.acc + (Date.now() - s.startedAt), days: swDays(s) });
    setStudying(null);
  }, [setStudying]);
  const swFinish = useCallback(() => {
    const s = swRef.current;
    const ms = swTotal(s) - (s.saved ?? 0);
    if (ms >= 60000)
      saveSession(
        Math.round(ms / 60000),
        stateRef.current.courseId,
        "stopwatch",
        stateRef.current.link,
        swDays(s),
        `stopwatch:${s.startedAt}:${s.acc}:${s.saved ?? 0}`,
      );
    if (s.awayAt) saveBreak(s.awayAt, Date.now());
    setSw({ startedAt: null, acc: 0 });
    setState((st) => (st.link ? { ...st, link: null, linkMs: 0 } : st));
    setStudying(null);
  }, [saveSession, saveBreak, setStudying]);
  const swDiscard = useCallback(() => {
    setSw({ startedAt: null, acc: 0 });
    setState((st) => (st.link ? { ...st, link: null, linkMs: 0 } : st));
    setStudying(null);
  }, [setStudying]);

  const toggle = useCallback(() => {
    if (mode === "stopwatch") return swRef.current.startedAt ? swPause() : swStart();
    return stateRef.current.endsAt ? pause() : start();
  }, [mode, start, pause, swStart, swPause]);

  const reset = useCallback(() => {
    setStudying(null);
    endBreaks(stateRef.current);
    setState((s) => ({
      ...s,
      phase: "focus",
      endsAt: null,
      remaining: minutesFor("focus") * 60,
      startedAt: null,
      link: null,
      saved: 0,
      days: undefined,
      cutAt: undefined,
      linkMs: 0,
      awayAt: null,
      breakAt: null,
    }));
  }, [setStudying, minutesFor, endBreaks]);

  const skip = useCallback(() => setState(finishPhase(stateRef.current, false)), [finishPhase]);
  // A timer started from the plan keeps its course until you stop it.
  const setCourse = useCallback((courseId: string | null) => setState((s) => (s.link ? s : { ...s, courseId })), []);

  const stop = useCallback(() => {
    if (mode === "stopwatch") swFinish();
    else {
      const s = stateRef.current;
      // Save the focus time so far (a break has nothing to save).
      if (s.phase === "focus" && s.startedAt) finishPhase(s, false);
    }
    reset();
  }, [mode, swFinish, finishPhase, reset]);

  const restart = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === "focus" && s.startedAt) finishPhase(s, false);
    reset();
    setState((x) => ({ ...x, round: 0 }));
  }, [finishPhase, reset]);

  const stopAll = useCallback(() => {
    const s = swRef.current;
    if (s.startedAt || s.acc) swFinish();
    const st = stateRef.current;
    if (st.phase === "focus" && st.startedAt) finishPhase(st, false);
    reset();
  }, [swFinish, finishPhase, reset]);

  const startLinked = useCallback(
    (link: SessionLink, as?: TimerMode) => {
      if (typeof Notification !== "undefined" && Notification.permission === "default")
        Notification.requestPermission();
      // Whatever was running first gets saved for what it was for.
      if (mode === "stopwatch") {
        if (swRef.current.startedAt || swRef.current.acc) swFinish();
      } else {
        const s = stateRef.current;
        if (s.phase === "focus" && s.startedAt) finishPhase(s, false);
        endBreaks(s);
      }
      // Started as the other kind of timer (the play button asks): switch, with the old one stopped.
      const m = as ?? mode;
      if (m !== mode) {
        if (mode === "pomodoro")
          setState((s) => ({
            ...s,
            phase: "focus",
            endsAt: null,
            startedAt: null,
            remaining: minutesFor("focus") * 60,
          }));
        setMode(m);
      }
      const t = Date.now();
      if (m === "stopwatch") {
        setSw({ startedAt: t, acc: 0 });
        setState((s) => ({ ...s, courseId: link.courseId, link, linkMs: 0 }));
        setStudying({ courseId: link.courseId, until: new Date(t + 4 * 3600000) });
      } else {
        const endsAt = t + minutesFor("focus") * 60000;
        setState((s) => ({
          ...s,
          phase: "focus",
          endsAt,
          remaining: minutesFor("focus") * 60,
          startedAt: t,
          len: minutesFor("focus") * 60,
          saved: 0,
          days: undefined,
          cutAt: undefined,
          linkMs: 0,
          awayAt: null,
          breakAt: null,
          courseId: link.courseId,
          link,
        }));
        setStudying({ courseId: link.courseId, until: new Date(endsAt) });
      }
      setNow(t);
    },
    [mode, setMode, swFinish, finishPhase, endBreaks, minutesFor, setStudying],
  );

  // Keyboard shortcuts and the command palette send these events.
  useEffect(() => {
    const onToggle = () => (timerOverride.current ?? { toggle }).toggle();
    const onFocus = () => setFocusMode((f) => !f);
    window.addEventListener(TOGGLE_TIMER_EVENT, onToggle);
    window.addEventListener(FOCUS_MODE_EVENT, onFocus);
    return () => {
      window.removeEventListener(TOGGLE_TIMER_EVENT, onToggle);
      window.removeEventListener(FOCUS_MODE_EVENT, onFocus);
    };
  }, [toggle]);

  // ---------- What you're working on (the timeline in focus mode) ----------
  const today = todayISO();
  const doneKey = `${DONE_STORE}:${today}`;
  const [doneState, setDoneState] = useState<{ key: string; list: RoomDone[] }>({ key: "", list: [] });
  const done = doneState.key === doneKey ? doneState.list : readDone(doneKey);
  const setDone = (list: RoomDone[]) => {
    setDoneState({ key: doneKey, list });
    try {
      // Only today's is shown, so older days can go.
      for (const k of Object.keys(localStorage))
        if (k.startsWith(DONE_STORE + ":") && k !== doneKey) localStorage.removeItem(k);
      localStorage.setItem(doneKey, JSON.stringify(list.slice(0, 100)));
    } catch {}
  };
  const link = state.link ?? null;
  // Started with a play button, the link doesn't say what kind of item it is.
  const kindOf = (l: SessionLink): RoomTask["kind"] =>
    (l as Partial<RoomTask>).kind ??
    (tasks.some((x) => x.id === l.itemId)
      ? "task"
      : chapters.some((x) => x.id === l.itemId)
        ? "chapter"
        : lessons.some((x) => x.id === l.itemId)
          ? "lesson"
          : "block");
  const task: RoomTask | null = link && { ...link, kind: kindOf(link) };
  const unsaved = () =>
    mode === "stopwatch"
      ? Math.max(0, swTotal(swRef.current) - (swRef.current.saved ?? 0))
      : blockUnsaved(stateRef.current);
  /**
   * Saves the time so far for what you're on and moves on to `next`, while the timer keeps going. Less than a
   * minute carries over to the next one, unless you're done with this one (`drop`).
   */
  const moveOn = (next: SessionLink | null, linkMs = 0, drop = false) => {
    const s = stateRef.current;
    const ms = unsaved();
    const cut = drop || ms >= 60000;
    if (ms >= 60000) {
      const days = mode === "stopwatch" ? swDays(swRef.current) : blockDays(s);
      saveSession(Math.round(ms / 60000), s.courseId, mode, s.link, days);
    }
    const cutAt = Date.now();
    if (cut && mode === "stopwatch") setSw((x) => ({ ...x, saved: (x.saved ?? 0) + ms, days: undefined, cutAt }));
    setState((x) => ({
      ...x,
      ...(cut && mode === "pomodoro" ? { saved: (x.saved ?? 0) + ms, days: undefined, cutAt } : {}),
      link: next,
      linkMs,
      courseId: next ? next.courseId : x.courseId,
    }));
    // Friends see the course you're on.
    const w = swRef.current;
    if (next && mode === "stopwatch" && w.startedAt)
      setStudying({
        courseId: next.courseId,
        until: new Date(w.startedAt + 4 * 3600000),
        since: new Date(Date.now() - swTotal(w)),
      });
    else if (next && mode === "pomodoro" && s.phase === "focus" && s.endsAt)
      setStudying({
        courseId: next.courseId,
        until: new Date(s.endsAt),
        since: new Date(s.endsAt - (s.len ?? 0) * 1000),
      });
  };
  // `now` only ticks while a timer runs, which is when this changes.
  const unsavedNow =
    mode === "stopwatch"
      ? swElapsed * 1000 - (sw.saved ?? 0)
      : state.phase === "focus" && state.startedAt
        ? ((state.len ?? 0) - left) * 1000 - (state.saved ?? 0)
        : 0;
  const flow: TaskFlow = {
    task,
    setTask: (next) => moveOn(next),
    completeTask() {
      if (!task) return;
      const ms = (state.linkMs ?? 0) + unsaved();
      moveOn(null, 0, true);
      setDone([
        {
          label: task.label,
          courseId: task.courseId,
          minutes: Math.round(ms / 60000),
          at: Date.now(),
          task,
          ...tickOff(task),
        },
        ...done,
      ]);
    },
    done,
    taskSeconds: link ? Math.max(0, Math.floor(((state.linkMs ?? 0) + Math.max(0, unsavedNow)) / 1000)) : 0,
    undoDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d) return;
      restore(d);
      setDone(done.filter((x) => x.at !== at));
      // Back to working on it, unless you already picked something else.
      if (d.task && !link) moveOn({ ...d.task, again: false, againPrev: null, againChanged: false } as RoomTask);
    },
    continueDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d?.task) return;
      setDone(done.filter((x) => x.at !== at));
      const next: RoomTask = { ...d.task, again: true, againPrev: d.prev ?? null, againChanged: !!d.changed };
      moveOn(next, d.minutes * 60000);
    },
    away: !!awayAt,
    awaySeconds: awayAt ? Math.max(0, Math.floor((now - awayAt) / 1000)) : 0,
    setAway(on) {
      if (on === !!awayAt) return;
      if (!on) return mode === "stopwatch" ? swStart() : start();
      const at = Date.now();
      setNow(at);
      if (mode === "stopwatch") {
        swPause();
        setSw((x) => ({ ...x, awayAt: at }));
      } else {
        pause();
        setState((x) => ({ ...x, awayAt: at }));
      }
    },
  };

  const api: TimerApi = {
    mode,
    setMode,
    stopwatch: {
      elapsed: swElapsed,
      running: swRunning,
      start: swStart,
      pause: swPause,
      finish: swFinish,
      discard: swDiscard,
    },
    state,
    running,
    left,
    total: minutesFor(state.phase) * 60,
    rounds: settings.rounds,
    settings,
    start,
    pause,
    toggle,
    reset,
    restart,
    canRestart: state.round > 0 || state.phase !== "focus" || !!state.startedAt,
    skip,
    setCourse,
    startLinked,
    stop,
    focusMode,
    setFocusMode,
    room: null,
    stopAll,
    flow,
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** The round progress ring with the time in the middle. */
export function TimerRing({ size = 124, stroke = 9 }: { size?: number; stroke?: number }) {
  const { state, left, total } = useTimer();
  const paused = useTimerPaused();
  const pct = total ? 1 - left / total : 0;
  const color = paused ? "var(--paused)" : state.phase === "focus" ? "var(--st-todo)" : "var(--st-ready)";
  const c = size / 2;
  const R = c - stroke / 2 - 1;
  const C = 2 * Math.PI * R;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={`shrink-0 overflow-visible ${paused ? "timer-paused" : ""}`}
      role="img"
      aria-label={
        t("{mm}:{ss} left", { mm: Math.floor(left / 60), ss: String(left % 60).padStart(2, "0") }) +
        (paused ? t(" · paused") : "")
      }
    >
      {paused && <PauseRipple c={c} r={R} stroke={stroke} />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={color}
        className="timer-arc"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .5s ease" }}
      />
      <text
        className="timer-time"
        x={c}
        y={c + size * 0.07}
        textAnchor="middle"
        fontSize={size * 0.2}
        fontWeight="700"
        fill="var(--text)"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {formatClock(left)}
      </text>
      <PauseFace size={size} on={paused} />
    </svg>
  );
}

/** "1h 05m" style, for the stopwatch. */
export function formatHM(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/** The stopwatch: hours and minutes big, seconds small; the ring fills once per hour. */
export function StopwatchRing({ size = 124, stroke = 9 }: { size?: number; stroke?: number }) {
  const { stopwatch } = useTimer();
  const paused = useTimerPaused();
  const e = stopwatch.elapsed;
  const pct = (e % 3600) / 3600;
  const c = size / 2;
  const R = c - stroke / 2 - 1;
  const C = 2 * Math.PI * R;
  const h = Math.floor(e / 3600);
  const m = Math.floor((e % 3600) / 60);
  const sec = e % 60;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={`shrink-0 overflow-visible ${paused ? "timer-paused" : ""}`}
      role="img"
      aria-label={t("{h} hours {m} minutes", { h: h, m: m }) + (paused ? t(" · paused") : "")}
    >
      {paused && <PauseRipple c={c} r={R} stroke={stroke} />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={paused ? "var(--paused)" : "var(--accent)"}
        className="timer-arc"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .5s ease" }}
      />
      <text
        className="timer-time"
        x={c}
        y={c + size * 0.06}
        textAnchor="middle"
        fontSize={size * (h >= 10 ? 0.15 : 0.17)}
        fontWeight="700"
        fill="var(--text)"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {h}:{String(m).padStart(2, "0")}:{String(sec).padStart(2, "0")}
      </text>
      <PauseFace size={size} on={paused} />
    </svg>
  );
}
