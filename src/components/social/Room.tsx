"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useData } from "@/lib/data";
import { getBackend, type StudyRoom } from "@/lib/backend";
import type { ChapterStatus, LessonStatus, SessionLink } from "@/lib/types";
import { useSaveSession } from "@/components/focus/SessionReview";
import { TimerContext, timerOverride, useTimer, type TimerApi } from "@/components/focus/TimerProvider";
import { t } from "@/lib/i18n";

/**
 * Study rooms: friends share one focus timer (Pomodoro) or one free timer that counts up. The room lives in the database
 * (rooms/{code}); everyone in it sees the same countdown and anyone in the
 * room can start, pause or skip. Each person's focus time is saved in their
 * own account, like the normal focus timer.
 */

// Every heartbeat is a write, and a read for everyone in the room, so keep them a couple of minutes apart.
const HERE_MS = 5 * 60000;
/**
 * Someone whose page is closed or asleep stops sending heartbeats, but they're still in the room until they press
 * Leave. Keep showing them (as "not on the page") for this long, so the room doesn't look emptier than it is.
 */
const STAY_MS = 12 * 3600000;
const HEARTBEAT_MS = 2 * 60000;

function chime() {
  try {
    const ctx = new AudioContext();
    [0, 0.2].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1046 : 784;
      g.gain.setValueAtTime(0.12, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.35);
    });
  } catch {}
}

interface RoomApi {
  code: string | null;
  room: StudyRoom | null;
  error: string | null;
  /** Seconds left in this phase, and the phase length. */
  left: number;
  total: number;
  running: boolean;
  /** Pomodoro (focus and break) or the free timer (counts up until someone stops it). */
  mode: "pomodoro" | "free";
  /** Free timer: seconds counted so far. */
  elapsed: number;
  /** Everyone in the room. idle: their page is closed or in the background, but they didn't leave. */
  here: { uid: string; name: string; photoURL: string | null; away: boolean; idle: boolean }[];
  create: (name: string, focus: number, brk: number, mode?: "pomodoro" | "free") => Promise<void>;
  join: (code: string) => Promise<boolean>;
  leave: () => Promise<void>;
  start: () => void;
  pause: () => void;
  skip: () => void;
  setLengths: (focus: number, brk: number) => void;
  /** Switches the whole room between Pomodoro and the free timer. */
  setMode: (mode: "pomodoro" | "free") => void;
  /** Free timer: everyone's time is saved and the timer goes back to 0:00. */
  stop: () => void;
  /** What you are working on in the room (only you see it). Your room time counts for it. */
  task: RoomTask | null;
  /** Switch to something else: the time so far is saved for what you were on. The room timer keeps going. */
  setTask: (task: RoomTask | null) => void;
  /** Done with it: saves the time it took, ticks it off, and you pick the next one. */
  completeTask: () => void;
  /**
   * Not done, but on to something else (stuck, or saving it for later): its time is saved, its status stays as
   * it is, and it waits in the timeline to be resumed. `next` is what you work on now (or nothing yet).
   */
  parkTask: (next: RoomTask | null) => void;
  /** What you finished in this room, newest first (kept in this browser, per room). */
  done: RoomDone[];
  /**
   * Your own break: the room's timer keeps going for everyone, but your time isn't counted (for your stats or for
   * what you're working on) until you're back. Others see you're on a break.
   */
  away: boolean;
  /** How long you've been on your break (seconds), for the break clock. */
  awaySeconds: number;
  setAway: (away: boolean) => void;
  /** Seconds you've spent on what you're working on now, in this room (breaks not counted). */
  taskSeconds: number;
  /** Pressed Complete by accident: back to how it was, and back to working on it. */
  undoDone: (at: number) => void;
  /** Work on a finished item some more: it stays done, and its time keeps adding up from where it was. */
  continueDone: (at: number) => void;
}

/** One thing you completed in a study room, for the "Done in this room" timeline. */
export interface RoomDone {
  label: string;
  courseId: string | null;
  minutes: number;
  /** When you pressed Complete (ms). */
  at: number;
  /** What it was, and its status before (for Undo). */
  task?: RoomTask;
  prev?: string | null;
  changed?: boolean;
  /** Switched away from it without finishing it: shown as paused, with Resume. */
  parked?: boolean;
}

/** A task, planned block, chapter or lesson you work on in a study room. */
export type RoomTask = SessionLink & {
  kind: "task" | "block" | "chapter" | "lesson";
  /** Continued after it was completed: completing it again doesn't move its status again. */
  again?: boolean;
  /** With again: its status before the first Complete, so Undo still puts that back. */
  againPrev?: string | null;
  againChanged?: boolean;
};
const TASK_STORE = "room-task";
/** The room you're on a personal break in (its code), kept in this browser so a refresh keeps the break. */
const AWAY_STORE = "room-away";
/** When that break started (ms). */
const AWAY_SINCE_STORE = "room-away-since";
/**
 * The room time you've collected but that isn't saved yet, kept in this browser (written every second), so closing
 * the browser or the tab doesn't lose it. `at` is when it was last written; the rest says which run of the timer
 * it belongs to.
 */
const ACC_STORE = "room-acc";
interface StoredAcc {
  code: string;
  ms: number;
  since: number | null;
  taskMs: number;
  phase: StudyRoom["phase"];
  ends_at: number | null;
  round: number;
  at: number;
}
function readAcc(): StoredAcc | null {
  try {
    return JSON.parse(localStorage.getItem(ACC_STORE) ?? "null");
  } catch {
    return null;
  }
}

function readDone(key: string | null): RoomDone[] {
  if (!key || typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

const NEXT_CHAPTER: Record<ChapterStatus, ChapterStatus> = {
  todo: "ready",
  active: "ready",
  ready: "mastered",
  mastered: "mastered",
};

const Ctx = createContext<RoomApi | null>(null);
export function useRoom() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoom must be used inside <RoomProvider>");
  return v;
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    profile,
    setProfile,
    tasks,
    blocks,
    chapters,
    lessons,
    courses,
    setRoomStatus,
    setTaskStatus,
    toggleBlockDone,
    update: updateRow,
  } = useData();
  const saveSession = useSaveSession();
  // Kept in this browser, so a refresh doesn't forget what you were on.
  const [task, setTaskState] = useState<RoomTask | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(TASK_STORE) ?? "null");
    } catch {
      return null;
    }
  });
  const code = profile?.room_code ?? null;
  const [awayCode, setAwayCode] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AWAY_STORE);
    } catch {
      return null;
    }
  });
  const away = !!code && awayCode === code;
  const [awaySince, setAwaySince] = useState<number | null>(() => {
    try {
      // A break from before we kept its start: its clock starts now.
      return Number(localStorage.getItem(AWAY_SINCE_STORE)) || Date.now();
    } catch {
      return null;
    }
  });
  const awayRef = useRef(away);
  useEffect(() => {
    awayRef.current = away;
  }, [away]);
  // Room time spent on the current task (for the timeline), saved or not.
  const taskMs = useRef(0);
  const taskRef = useRef(task);
  useEffect(() => {
    taskRef.current = task;
    try {
      if (task) localStorage.setItem(TASK_STORE, JSON.stringify(task));
      else localStorage.removeItem(TASK_STORE);
    } catch {}
  }, [task]);
  const doneKey = code ? `room-done:${code}` : null;
  const [doneState, setDoneState] = useState<{ key: string | null; list: RoomDone[] }>({ key: null, list: [] });
  // The list belongs to the room you're in; read it when you enter one.
  const done = doneState.key === doneKey ? doneState.list : readDone(doneKey);
  const setDone = (list: RoomDone[]) => {
    setDoneState({ key: doneKey, list });
    try {
      if (doneKey) localStorage.setItem(doneKey, JSON.stringify(list.slice(0, 100)));
    } catch {}
  };
  const [room, setRoom] = useState<StudyRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const awaySeconds = away && awaySince ? Math.max(0, Math.floor((now - awaySince) / 1000)) : 0;
  // Seconds on what you're working on now (updated with the tick).
  const [taskSeconds, setTaskSeconds] = useState(0);
  const roomRef = useRef<StudyRoom | null>(null);
  // Focus time you were in the room for, saved as a session when the focus block ends.
  const acc = useRef<{ ms: number; since: number | null }>({ ms: 0, since: null });

  /** Writes the unsaved room time to this browser. */
  const persistAcc = useCallback(() => {
    const r = roomRef.current;
    if (!code || !r) return;
    const a = acc.current;
    const v: StoredAcc = {
      code,
      ms: a.ms,
      since: a.since,
      taskMs: taskMs.current,
      phase: r.phase,
      ends_at: r.ends_at,
      round: r.round,
      at: Date.now(),
    };
    try {
      localStorage.setItem(ACC_STORE, JSON.stringify(v));
    } catch {}
  }, [code]);

  /** Saves the room time collected so far, for what you're working on (if anything). */
  const flushFocus = useCallback(() => {
    const a = acc.current;
    const mins = a.ms / 60000;
    acc.current = { ms: 0, since: null };
    taskMs.current += a.ms;
    const t = taskRef.current;
    if (mins >= 1) saveSession(Math.round(mins), t?.courseId ?? null, "room", t ?? undefined);
    persistAcc();
  }, [saveSession, persistAcc]);

  /** Counts the running time up to now, without stopping anything (to split it between two tasks). */
  const cut = () => {
    const r = roomRef.current;
    const a = acc.current;
    const n = Date.now();
    if (r && (r.phase === "focus" || r.phase === "free") && r.ends_at && a.since !== null) {
      a.ms += Math.max(0, (r.phase === "focus" ? Math.min(n, r.ends_at) : n) - a.since);
      a.since = n;
    }
  };
  /** Saves the time for the current task when there's at least a minute; less carries over to the next. */
  const splitOff = () => {
    cut();
    const a = acc.current;
    if (a.ms < 60000) return;
    const since = a.since;
    flushFocus();
    acc.current.since = since;
  };

  // Follow the room.
  useEffect(() => {
    if (!code || !user) return;
    // Back after closing the browser (or a refresh): pick up the time you had collected in this room.
    let restore = readAcc();
    if (restore && restore.code !== code) restore = null;
    const off = getBackend().watchRoom(
      code,
      (r) => {
        const prev = roomRef.current;
        const tk = Date.now();
        const a = acc.current;
        if (!prev && restore && r) {
          const s = restore;
          restore = null;
          const counting = (s.phase === "focus" || s.phase === "free") && s.ends_at !== null && s.since !== null;
          // The same run of the timer is still going: the time while the browser was closed counts too.
          const sameRun = r.phase === s.phase && r.ends_at === s.ends_at && r.round === s.round;
          let ms = s.ms;
          if (counting) {
            // A focus block ends by itself; a free timer that someone stopped counts until you last had the page open.
            const until = sameRun ? tk : s.phase === "focus" ? Math.min(tk, s.ends_at!) : s.at;
            ms += Math.max(0, (s.phase === "focus" ? Math.min(until, s.ends_at!) : until) - s.since!);
          }
          a.ms = ms;
          a.since = null;
          taskMs.current = s.taskMs;
          // That run is over: save it now (with the review popup), like when you see it end.
          if (!sameRun) flushFocus();
        }
        if (prev && (prev.phase === "focus" || prev.phase === "free") && prev.ends_at && a.since !== null) {
          a.ms += Math.max(0, (prev.phase === "focus" ? Math.min(tk, prev.ends_at) : tk) - a.since);
          a.since = null;
        }
        if (prev && r && prev.phase !== r.phase) {
          if (prev.phase === "focus" || prev.phase === "free") flushFocus();
          if (prev.phase !== "free" && r.phase !== "free") chime();
        } else if (prev && r && prev.phase === "free" && r.round !== prev.round) {
          // Someone stopped the free timer: save what you studied.
          flushFocus();
        }
        if (r && (r.phase === "focus" || r.phase === "free") && r.ends_at && !awayRef.current) a.since = tk;
        roomRef.current = r;
        persistAcc();
        setRoom(r);
        setError(r ? null : t("This room was closed."));
      },
      (e) => setError(e.message),
    );
    return () => {
      off();
      roomRef.current = null;
    };
  }, [code, user, flushFocus, persistAcc]);

  // Say "I'm here" now and then, so others see who is in the room.
  useEffect(() => {
    if (!code || !user) return;
    const ping = () =>
      getBackend()
        .setRoomMember(code, user.uid, {
          name: user.name || t("Friend"),
          photoURL: user.photoURL,
          seen: Date.now(),
          ...(awayRef.current ? { away: true } : {}),
        })
        .catch(() => {});
    ping();
    const tk = setInterval(ping, HEARTBEAT_MS);
    // Back on the page (browsers slow down timers in background tabs): say so right away.
    const onVisible = () => document.visibilityState === "visible" && ping();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(tk);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Going on a break or coming back pings right away too, so the others see it.
  }, [code, user, away]);

  // Tick, and move to the next phase when the time is up (only one person's write wins).
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      persistAcc();
      const r = roomRef.current;
      // What you're on now: its saved time, plus the room time collected since (up to the end of a focus block).
      const a = acc.current;
      const to = r?.phase === "focus" && r.ends_at ? Math.min(n, r.ends_at) : n;
      setTaskSeconds(
        taskRef.current
          ? Math.floor((taskMs.current + a.ms + (a.since !== null ? Math.max(0, to - a.since) : 0)) / 1000)
          : 0,
      );
      if (r?.ends_at && r.phase !== "free" && n >= r.ends_at) {
        const toBreak = r.phase === "focus";
        getBackend()
          .advanceRoom(
            code,
            r.ends_at,
            toBreak
              ? { phase: "break", ends_at: r.ends_at + r.brk * 60000, remaining: r.brk * 60, round: r.round + 1 }
              : { phase: "focus", ends_at: null, remaining: r.focus * 60 },
          )
          .catch(() => {});
      }
    }, 1000);
    return () => clearInterval(t);
  }, [code, persistAcc]);

  const running = !!room?.ends_at;
  const free = room?.phase === "free";

  // Friends see you under "Studying right now" while you're in a room (with its name and what the timer does).
  const statusCourse = courses.find((c) => c.id === task?.courseId)?.name ?? null;
  useEffect(() => {
    if (!code || !room) return setRoomStatus(null);
    const counting = !!room.ends_at && room.phase !== "break";
    setRoomStatus({
      name: room.name,
      phase: room.phase,
      running: !!room.ends_at,
      away,
      // Free timer: ends_at is when it read 0:00. Focus: the block started one focus length before it ends.
      since: counting ? (room.phase === "free" ? room.ends_at! : room.ends_at! - room.focus * 60000) : null,
      course: statusCourse,
    });
  }, [code, room, away, statusCourse, setRoomStatus]);
  useEffect(() => () => setRoomStatus(null), [setRoomStatus]);
  const total = room && !free ? (room.phase === "focus" ? room.focus : room.brk) * 60 : 0;
  const left =
    room && !free ? (room.ends_at ? Math.max(0, Math.round((room.ends_at - now) / 1000)) : room.remaining) : 0;
  const elapsed =
    room && free ? (room.ends_at ? Math.max(0, Math.floor((now - room.ends_at) / 1000)) : room.remaining) : 0;
  const here = room
    ? Object.entries(room.members)
        .filter(([uid, m]) => uid === user?.uid || now - m.seen < STAY_MS)
        .map(([uid, m]) => ({
          uid,
          name: m.name,
          photoURL: m.photoURL,
          away: !!m.away,
          idle: uid !== user?.uid && now - m.seen >= HERE_MS,
        }))
        // A fixed order, so faces don't jump around: you first, then by name (status changes don't move anyone).
        .sort((a, b) =>
          a.uid === user?.uid
            ? -1
            : b.uid === user?.uid
              ? 1
              : a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid),
        )
    : [];

  const update = (patch: Parameters<ReturnType<typeof getBackend>["updateRoom"]>[1]) => {
    if (code)
      getBackend()
        .updateRoom(code, patch)
        .catch((e) => setError(e.message));
  };

  const api: RoomApi = {
    code,
    room,
    error,
    left,
    total,
    running,
    mode: free ? "free" : "pomodoro",
    elapsed,
    here,
    async create(name, focus, brk, mode = "pomodoro") {
      if (!user) return;
      const c = await getBackend().createRoom({
        owner: user.uid,
        name: (name.trim() || t("Study room")).slice(0, 60),
        focus,
        brk,
        phase: mode === "free" ? "free" : "focus",
        ends_at: null,
        remaining: mode === "free" ? 0 : focus * 60,
        round: 0,
        members: { [user.uid]: { name: user.name || t("Friend"), photoURL: user.photoURL, seen: Date.now() } },
        created_at: new Date().toISOString(),
      });
      setError(null);
      setProfile({ room_code: c });
    },
    async join(raw) {
      if (!user) return false;
      const c = raw.trim().toUpperCase();
      try {
        await getBackend().setRoomMember(c, user.uid, {
          name: user.name || t("Friend"),
          photoURL: user.photoURL,
          seen: Date.now(),
        });
      } catch {
        return false;
      }
      setError(null);
      setProfile({ room_code: c });
      return true;
    },
    async leave() {
      if (!code || !user) return;
      const r = roomRef.current;
      const a = acc.current;
      if ((r?.phase === "focus" || r?.phase === "free") && a.since !== null) a.ms += Date.now() - a.since;
      flushFocus();
      try {
        localStorage.removeItem(ACC_STORE);
      } catch {}
      setTaskState(null);
      setAwayCode(null);
      try {
        localStorage.removeItem(AWAY_STORE);
      } catch {}
      setProfile({ room_code: null, room_invite: null });
      setRoom(null);
      const b = getBackend();
      await b.setRoomMember(code, user.uid, null).catch(() => {});
      // The last one out closes the room.
      const others = r ? Object.keys(r.members).filter((u) => u !== user.uid) : [];
      if (r?.owner === user.uid && others.every((u) => Date.now() - r.members[u].seen > HERE_MS)) {
        await b.deleteRoom(code).catch(() => {});
      }
    },
    start() {
      if (!room || room.ends_at) return;
      if (room.phase === "free") return update({ ends_at: Date.now() - room.remaining * 1000 });
      update({ ends_at: Date.now() + room.remaining * 1000 });
    },
    pause() {
      if (!room?.ends_at) return;
      if (room.phase === "free")
        return update({ ends_at: null, remaining: Math.max(0, Math.floor((Date.now() - room.ends_at) / 1000)) });
      update({ ends_at: null, remaining: Math.max(1, Math.round((room.ends_at - Date.now()) / 1000)) });
    },
    stop() {
      if (!room || room.phase !== "free") return;
      update({ ends_at: null, remaining: 0, round: room.round + 1 });
    },
    setMode(mode) {
      if (!room || (mode === "free") === (room.phase === "free")) return;
      if (mode === "free") update({ phase: "free", ends_at: null, remaining: 0 });
      else update({ phase: "focus", ends_at: null, remaining: room.focus * 60 });
    },
    skip() {
      if (!room || room.phase === "free") return;
      if (room.phase === "focus")
        update({
          phase: "break",
          ends_at: Date.now() + room.brk * 60000,
          remaining: room.brk * 60,
          round: room.round + 1,
        });
      else update({ phase: "focus", ends_at: null, remaining: room.focus * 60 });
    },
    task,
    setTask(next) {
      splitOff();
      taskMs.current = 0;
      setTaskSeconds(0);
      setTaskState(next);
    },
    done,
    away,
    awaySeconds,
    setAway(on) {
      if (!code || on === awayRef.current) return;
      if (on) {
        // Count your time up to now, then stop counting for you.
        cut();
        acc.current.since = null;
      } else {
        // Back: count from now, if the room is counting.
        const r = roomRef.current;
        if (r && (r.phase === "focus" || r.phase === "free") && r.ends_at) acc.current.since = Date.now();
      }
      awayRef.current = on;
      setAwayCode(on ? code : null);
      const since = on ? Date.now() : null;
      setAwaySince(since);
      try {
        if (on) {
          localStorage.setItem(AWAY_STORE, code);
          localStorage.setItem(AWAY_SINCE_STORE, String(since));
        } else {
          localStorage.removeItem(AWAY_STORE);
          localStorage.removeItem(AWAY_SINCE_STORE);
        }
      } catch {}
      persistAcc();
    },
    taskSeconds,
    completeTask() {
      const t = taskRef.current;
      if (!t) return;
      // Everything up to now counts for this one (under a minute isn't saved as a session, but shows here).
      cut();
      const since = acc.current.since;
      flushFocus();
      acc.current.since = since;
      // What it was before, so Undo can put it back.
      let prev: string | null = null;
      let changed = true;
      if (t.again) {
        prev = t.againPrev ?? null;
        changed = !!t.againChanged;
      } else if (t.kind === "task") {
        const row = tasks.find((x) => x.id === t.itemId);
        prev = row?.status ?? null;
        if (row && row.status !== "done") setTaskStatus(row, "done");
        else changed = false;
      } else if (t.kind === "block") {
        const b = blocks.find((x) => x.id === t.itemId);
        if (b && !b.done) toggleBlockDone(b);
        else changed = false;
      } else if (t.kind === "chapter") {
        const c = chapters.find((x) => x.id === t.itemId);
        prev = c?.status ?? null;
        if (c) updateRow("chapters", c.id, { status: NEXT_CHAPTER[c.status], status_at: new Date().toISOString() });
        else changed = false;
      } else if (t.kind === "lesson") {
        prev = lessons.find((x) => x.id === t.itemId)?.status ?? null;
        updateRow("lessons", t.itemId, { status: "done", status_at: new Date().toISOString() });
      }
      setDone([
        {
          label: t.label,
          courseId: t.courseId,
          minutes: Math.round(taskMs.current / 60000),
          at: Date.now(),
          task: t,
          prev: changed ? prev : null,
          changed,
        },
        ...done,
      ]);
      taskMs.current = 0;
      setTaskState(null);
    },
    parkTask(next) {
      const t = taskRef.current;
      if (!t) return next && setTaskState(next);
      // Its time so far is saved, but nothing gets ticked off.
      splitOff();
      setDone([
        {
          label: t.label,
          courseId: t.courseId,
          minutes: Math.round(taskMs.current / 60000),
          at: Date.now(),
          task: t,
          parked: true,
        },
        ...done,
      ]);
      taskMs.current = 0;
      setTaskSeconds(0);
      setTaskState(next);
    },
    undoDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d) return;
      const t = d.task;
      // Put its status back (the time you studied stays saved: you really did study it).
      if (t && d.changed) {
        if (t.kind === "task") {
          const row = tasks.find((x) => x.id === t.itemId);
          if (row && row.status === "done") setTaskStatus(row, (d.prev as "todo" | "active") || "todo");
        } else if (t.kind === "block") {
          const b = blocks.find((x) => x.id === t.itemId);
          if (b?.done) toggleBlockDone(b);
        } else if (t.kind === "chapter" && d.prev) {
          updateRow("chapters", t.itemId, { status: d.prev as ChapterStatus });
        } else if (t.kind === "lesson" && d.prev) {
          updateRow("lessons", t.itemId, { status: d.prev as LessonStatus });
        }
      }
      setDone(done.filter((x) => x.at !== at));
      // Back to working on it, unless you already picked something else.
      if (t && !taskRef.current) setTaskState({ ...t, again: false, againPrev: undefined, againChanged: undefined });
    },
    continueDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d?.task) return;
      // Whatever you were on gets its time first, then this one picks up with its earlier minutes.
      splitOff();
      taskMs.current = d.minutes * 60000;
      setTaskSeconds(d.minutes * 60);
      setDone(done.filter((x) => x.at !== at));
      // A paused one simply picks up again; a completed one stays done (see RoomTask.again).
      setTaskState(
        d.parked ? d.task : { ...d.task, again: true, againPrev: d.prev ?? null, againChanged: !!d.changed },
      );
    },
    setLengths(focus, brk) {
      if (!room) return;
      const f = Math.min(180, Math.max(1, focus));
      const b = Math.min(60, Math.max(1, brk));
      update(
        room.ends_at || room.phase === "free"
          ? { focus: f, brk: b }
          : { focus: f, brk: b, remaining: (room.phase === "focus" ? f : b) * 60 },
      );
    },
  };

  return (
    <Ctx.Provider value={api}>
      <RoomTimerBridge>{children}</RoomTimerBridge>
    </Ctx.Provider>
  );
}

/**
 * While you're in a room, every timer in the app (dashboard and My Day widgets, focus mode, the floating window,
 * the top bar, play buttons, shortcuts) shows and runs the room's timer. Your own timer is stopped and saved when
 * you join, so the same minutes never count twice.
 */
function RoomTimerBridge({ children }: { children: React.ReactNode }) {
  const own = useTimer();
  const r = useRoom();
  const { tasks } = useData();
  const inRoom = !!(r.code && r.room);

  // Joining a room: save and stop whatever your own timer was doing.
  const { stopAll } = own;
  useEffect(() => {
    if (inRoom) stopAll();
    // Only when you enter a room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inRoom]);

  const toggle = r.running ? r.pause : r.start;
  useEffect(() => {
    timerOverride.current = inRoom ? { toggle } : null;
    return () => {
      timerOverride.current = null;
    };
  }, [inRoom, toggle]);

  if (!inRoom) return <>{children}</>;
  const room = r.room!;
  const free = r.mode === "free";
  const link = r.task
    ? {
        itemId: r.task.itemId,
        courseId: r.task.courseId,
        chapterId: r.task.chapterId,
        lessonId: r.task.lessonId,
        label: r.task.label,
      }
    : null;
  const api: TimerApi = {
    ...own,
    mode: free ? "stopwatch" : "pomodoro",
    setMode: (m) => r.setMode(m === "stopwatch" ? "free" : "pomodoro"),
    stopwatch: {
      elapsed: r.elapsed,
      running: free && r.running,
      start: r.start,
      pause: r.pause,
      finish: r.stop,
      discard: r.stop,
    },
    state: {
      phase: room.phase === "break" ? "short" : "focus",
      endsAt: free ? null : room.ends_at,
      remaining: r.left,
      round: room.round,
      courseId: r.task?.courseId ?? null,
      startedAt: null,
      link,
    },
    running: !free && r.running,
    left: r.left,
    total: r.total,
    settings: { ...own.settings, focus: room.focus, short: room.brk, long: room.brk },
    start: r.start,
    pause: r.pause,
    toggle,
    reset: r.pause,
    skip: r.skip,
    setCourse: () => {},
    startLinked: (l) => {
      // Play on a planned block or task: work on it in the room, and start the room timer if it's stopped.
      r.setTask({ ...l, kind: tasks.some((t) => t.id === l.itemId) ? "task" : "block" });
      if (!r.running) r.start();
    },
    // Stop on something you're working on: its time so far is saved, the room's timer keeps going.
    stop: () => (r.task ? r.setTask(null) : free ? r.stop() : r.pause()),
    room: { name: room.name },
    stopAll: () => {},
  };
  return <TimerContext.Provider value={api}>{children}</TimerContext.Provider>;
}

/** A ring showing how much of the room's phase is done. */
export function RoomRing({ size = 150, stroke = 10 }: { size?: number; stroke?: number }) {
  const { room, left, total, away, awaySeconds } = useRoom();
  const pct = total ? 1 - left / total : 0;
  const color = away ? "var(--muted)" : room?.phase === "break" ? "var(--st-ready)" : "var(--st-todo)";
  const c = size / 2;
  const R = c - stroke / 2 - 1;
  const C = 2 * Math.PI * R;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={`shrink-0 ${away ? "room-away" : ""}`}
      role="img"
      aria-label={
        away
          ? t("You're on a break") + " · " + t("{mm}:{ss} left", { mm: mm, ss: ss })
          : t("{mm}:{ss} left", { mm: mm, ss: ss })
      }
    >
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .6s ease" }}
      />
      <g className={`room-face ${away ? "" : "room-face-on"}`}>
        <text
          x={c}
          y={c + size * 0.07}
          textAnchor="middle"
          fontSize={size * 0.2}
          fontWeight="700"
          fill="var(--text)"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {mm}:{ss}
        </text>
      </g>
      <BreakFace size={size} secs={awaySeconds} on={away} />
    </svg>
  );
}

/** The room's free timer: hours and minutes big, seconds small; the ring fills once per hour. */
export function RoomStopwatchRing({ size = 150, stroke = 10 }: { size?: number; stroke?: number }) {
  const { elapsed: e, away, awaySeconds } = useRoom();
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
      className={`shrink-0 ${away ? "room-away" : ""}`}
      role="img"
      aria-label={
        away
          ? t("You're on a break") + " · " + t("{h} hours {m} minutes", { h: h, m: m })
          : t("{h} hours {m} minutes", { h: h, m: m })
      }
    >
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={away ? "var(--muted)" : "var(--accent)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .6s ease" }}
      />
      <g className={`room-face ${away ? "" : "room-face-on"}`}>
        <text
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
      </g>
      <BreakFace size={size} secs={awaySeconds} on={away} />
    </svg>
  );
}

/**
 * Inside a room ring while you're on your own break: a steaming cup and how long your break has been going.
 * The room's time slides away and this comes in (and back again when you return).
 */
function BreakFace({ size, secs, on }: { size: number; secs: number; on: boolean }) {
  const c = size / 2;
  const brk = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  // The cup: a 24-unit drawing scaled to the ring.
  const k = (size * 0.24) / 24;
  return (
    <g className={`room-face room-face-break ${on ? "room-face-on" : ""}`} aria-hidden>
      <g
        className="room-cup"
        transform={`translate(${c - 12 * k} ${c - size * 0.27}) scale(${k})`}
        fill="none"
        stroke="var(--st-ready-fg)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="room-steam" d="M8 7c-1-1.2 1-2.2 0-3.6" />
        <path className="room-steam room-steam-2" d="M12 7c-1-1.2 1-2.2 0-3.6" />
        <path className="room-steam room-steam-3" d="M16 7c-1-1.2 1-2.2 0-3.6" />
        <path
          d="M4 10h14v5a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6z"
          fill="color-mix(in srgb, var(--st-ready) 25%, transparent)"
        />
        <path d="M18 12h1.5a2.5 2.5 0 0 1 0 5H18" />
      </g>
      <text
        x={c}
        y={c + size * 0.13}
        textAnchor="middle"
        fontSize={size * 0.15}
        fontWeight="700"
        fill="var(--st-ready-fg)"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {brk}
      </text>
      <text
        x={c}
        y={c + size * 0.24}
        textAnchor="middle"
        fontSize={size * 0.065}
        fontWeight="600"
        fill="var(--muted)"
        letterSpacing="0.08em"
      >
        {t("ON A BREAK")}
      </text>
    </g>
  );
}
