"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { readDone, useItemStatus, type RoomDone, type RoomTask, type TaskFlow } from "../focus/taskFlow";
import { LIVE_MAX_MS, ONLINE_MS, ROOM_STAY_MS } from "@/lib/presence";
import { useData } from "@/lib/data";
import { keepBeating } from "@/lib/beat";
import { getBackend, isPublicRoom, type StudyRoom } from "@/lib/backend";
import { useSaveSession } from "@/components/focus/SessionReview";
import {
  GAP_MS,
  closeRoom,
  countUpTo,
  enterRoom,
  followRoom,
  isCounting,
  sameRun,
  type RoomTime,
} from "@/lib/roomTime";
import { onSharedChange, readRaw, readShared, writeRaw, writeShared } from "@/lib/tabStore";
import { TimerContext, timerOverride, useTimer, type TimerApi } from "@/components/focus/TimerProvider";
import { t } from "@/lib/i18n";

/**
 * Study rooms: friends share one focus timer (Pomodoro) or one free timer that counts up. The room lives in the database
 * (rooms/{code}); everyone in it sees the same countdown and anyone in the
 * room can start, pause or skip. Each person's focus time is saved in their
 * own account, like the normal focus timer.
 */

/** No sign of life for this long: their page is closed or asleep (an open one sends one every 10 minutes). */
const HERE_MS = ONLINE_MS;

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

interface RoomApi extends TaskFlow {
  code: string | null;
  room: StudyRoom | null;
  error: string | null;
  /** Seconds left in this phase, and the phase length. */
  left: number;
  total: number;
  running: boolean;
  /** Pomodoro (focus and break) or the free timer (counts up until someone stops it). Picked when the room is made. */
  mode: "pomodoro" | "free";
  /** Free timer: seconds counted so far. */
  elapsed: number;
  /** Everyone in the room. idle: their page is closed or in the background, but they didn't leave. */
  here: { uid: string; name: string; photoURL: string | null; away: boolean; idle: boolean }[];
  /** Public: friends get a Join button under "Studying right now". Otherwise they need the code or an invite. */
  isPublic: boolean;
  /** Only the person who made the room can switch it. */
  canSetPublic: boolean;
  setPublic: (on: boolean) => void;
  create: (name: string, focus: number, brk: number, mode?: "pomodoro" | "free", isPublic?: boolean) => Promise<void>;
  /** Only when you're in no room: you leave yours first, so its time is always saved by you and never halfway. */
  join: (code: string) => Promise<boolean>;
  /** Joins a friend's public room. False if it's closed or private by now. */
  joinPublic: (code: string) => Promise<boolean>;
  leave: () => Promise<void>;
  start: () => void;
  pause: () => void;
  skip: () => void;
  setLengths: (focus: number, brk: number) => void;
  /** Free timer: everyone's time is saved and the timer goes back to 0:00. */
  stop: () => void;
}

const TASK_STORE = "room-task";
/** The room you're on a personal break in (its code), kept in this browser so a refresh keeps the break. */
const AWAY_STORE = "room-away";
/** When that break started (ms). */
const AWAY_SINCE_STORE = "room-away-since";
/**
 * The room time you've collected but that isn't saved yet (see roomTime.ts). It lives in this browser, so closing the
 * tab doesn't lose it and every window of the app works on the same one. "null" once you left.
 */
const TIME_STORE = "room-time";
/** Where older versions of the app kept it (each window its own copy). Only read when you update mid-session. */
const OLD_TIME_STORE = "room-acc";
function readTime(code: string | null): RoomTime | null {
  const raw = readRaw(TIME_STORE);
  const v = readShared<RoomTime | null>(raw === null ? OLD_TIME_STORE : TIME_STORE, null);
  return v && v.code === code ? v : null;
}
const readTask = () => readShared<RoomTask | null>(TASK_STORE, null);
const isAway = (code: string | null) => !!code && readRaw(AWAY_STORE) === code;

const Ctx = createContext<RoomApi | null>(null);
export function useRoom() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoom must be used inside <RoomProvider>");
  return v;
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, setProfile, courses, setRoomStatus, setLive } = useData();
  const { tickOff, restore } = useItemStatus();
  const saveSession = useSaveSession();
  // Kept in this browser, so a refresh doesn't forget what you were on, and other windows follow.
  const [task, setTaskShown] = useState<RoomTask | null>(readTask);
  const setTaskState = (next: RoomTask | null) => {
    writeRaw(TASK_STORE, next && JSON.stringify(next));
    setTaskShown(next);
  };
  // Left in another window: this one doesn't know the new profile yet, but isn't in the room anymore either.
  const [leftCode, setLeftCode] = useState<string | null>(null);
  const profileCode = profile?.room_code ?? null;
  const code = profileCode === leftCode ? null : profileCode;
  const [awayCode, setAwayCode] = useState<string | null>(() => readRaw(AWAY_STORE));
  const away = !!code && awayCode === code;
  // A break from before we kept its start: its clock starts now.
  const [awaySince, setAwaySince] = useState<number | null>(() => Number(readRaw(AWAY_SINCE_STORE)) || Date.now());
  const doneKey = code ? `room-done:${code}` : null;
  const [doneState, setDoneState] = useState<{ key: string | null; list: RoomDone[] }>({ key: null, list: [] });
  // The list belongs to the room you're in; read it when you enter one.
  const done = doneState.key === doneKey ? doneState.list : readDone(doneKey);
  const setDone = (list: RoomDone[]) => {
    setDoneState({ key: doneKey, list });
    if (doneKey) writeShared(doneKey, list.slice(0, 100));
  };
  const [room, setRoom] = useState<StudyRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const awaySeconds = away && awaySince ? Math.max(0, Math.floor((now - awaySince) / 1000)) : 0;
  // Seconds on what you're working on now (updated with the tick).
  const [taskSeconds, setTaskSeconds] = useState(0);
  const roomRef = useRef<StudyRoom | null>(null);

  /** Counts your unsaved room time on the leaderboard right away. */
  const showLive = useCallback(
    (v: RoomTime) =>
      setLive("room", {
        ms: v.ms,
        ...(v.days && { days: v.days.map(({ date, ms }) => ({ date, ms })) }),
        since: v.since,
        until: v.since && (v.phase === "focus" ? v.ends_at : v.since + LIVE_MAX_MS),
      }),
    [setLive],
  );
  // Another window picked something else, completed it, went on a break or left.
  useEffect(() => {
    const keys = [TASK_STORE, AWAY_STORE, AWAY_SINCE_STORE, TIME_STORE, ...(doneKey ? [doneKey] : [])];
    return onSharedChange(keys, (key) => {
      if (key === TASK_STORE) setTaskShown(readTask());
      else if (key === AWAY_STORE) setAwayCode(readRaw(AWAY_STORE));
      else if (key === AWAY_SINCE_STORE) setAwaySince(Number(readRaw(AWAY_SINCE_STORE)) || null);
      else if (key === doneKey) setDoneState({ key: doneKey, list: readDone(doneKey) });
      else {
        const v = readShared<RoomTime | null>(TIME_STORE, null);
        if (!v) setLeftCode(profileCode);
        else if (v.code === profileCode) {
          setLeftCode(null);
          showLive(v);
        }
      }
    });
  }, [doneKey, profileCode, showLive]);
  /** Keeps your unsaved room time (for every window). */
  const putTime = useCallback(
    (v: RoomTime) => {
      writeShared(TIME_STORE, v);
      showLive(v);
    },
    [showLive],
  );
  // Out of the room: nothing is running for you there anymore.
  useEffect(() => () => setLive("room", null), [code, setLive]);

  /** Saves the collected time for what you're working on (if anything). Returns what's left: nothing. */
  const saveTime = useCallback(
    (v: RoomTime): RoomTime => {
      const tk = readTask();
      if (v.ms >= 60000) saveSession(Math.round(v.ms / 60000), tk?.courseId ?? null, "room", tk, v.days);
      return { ...v, ms: 0, days: undefined, taskMs: v.taskMs + v.ms };
    },
    [saveSession],
  );
  /** Your time counted up to now, to split it between two things. The timer keeps going. */
  const timeNow = () => {
    const v = readTime(code);
    return v && countUpTo(v, Date.now());
  };

  /** Works in what the room's timer did. Only the first window to get here changes anything. */
  const follow = useCallback(
    (code: string, r: StudyRoom) => {
      const n = Date.now();
      const v = readTime(code);
      if (!v) return putTime(enterRoom(code, r, isAway(code), n));
      const { next, save } = followRoom(v, r, isAway(code), n);
      // Kept before saving, so another window that gets the same news finds it done.
      putTime(save ? { ...next, ms: 0, days: undefined, taskMs: next.taskMs + next.ms } : next);
      if (save) saveTime(next);
    },
    [putTime, saveTime],
  );

  // Follow the room.
  useEffect(() => {
    if (!code || !user) return;
    const off = getBackend().watchRoom(
      code,
      (r) => {
        const prev = roomRef.current;
        roomRef.current = r;
        if (r) {
          // Only when the timer changed: people coming and going don't matter for your time.
          if (!prev || !sameRun(prev, r)) follow(code, r);
          if (prev && prev.phase !== r.phase && prev.phase !== "free" && r.phase !== "free") chime();
        } else if (prev) {
          const v = readTime(code);
          if (v) putTime(closeRoom(v, Date.now()));
        }
        setRoom(r);
        setError(r ? null : t("This room was closed."));
      },
      (e) => setError(e.message),
    );
    return () => {
      off();
      roomRef.current = null;
    };
  }, [code, user, follow, putTime]);

  // Say "I'm here" now and then, so others see who is in the room. Going on a break, coming back or a new name or
  // picture goes out right away.
  const myName = user?.name || t("Friend");
  const myPhoto = user?.photoURL ?? null;
  const myUid = user?.uid;
  useEffect(() => {
    if (!code || !myUid) return;
    const sig = JSON.stringify([code, myUid, away, myName, myPhoto && myPhoto.length + myPhoto.slice(-40)]);
    return keepBeating("beat-room", sig, () => {
      getBackend()
        // Only these fields: whether your room is public has to stay as it is.
        .patchRoomMember(code, myUid, {
          name: myName,
          photoURL: myPhoto,
          seen: Date.now(),
          away: away || undefined,
        })
        .catch(() => {});
    });
  }, [code, myUid, myName, myPhoto, away]);

  // Tick, and move to the next phase when the time is up (only one person's write wins).
  useEffect(() => {
    if (!code) return;
    let asked = 0;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      const r = roomRef.current;
      const v = readTime(code);
      if (v && r) {
        if (n - v.at <= GAP_MS) putTime({ ...v, at: n });
        else if (n - asked > 10000) {
          // Just woke up (or reopened): the timer may have been stopped meanwhile, so ask before counting that time.
          asked = n;
          getBackend()
            .getRoom(code)
            .then((fresh) => {
              const cur = readTime(code);
              if (!fresh || !cur || roomRef.current === null) return;
              if (!sameRun(cur, fresh)) follow(code, fresh);
              else putTime({ ...cur, at: Date.now() });
            })
            .catch(() => {}); // offline: asks again
        }
      }
      // What you're on now: its saved time, plus the room time collected since.
      setTaskSeconds(v && readTask() ? Math.floor((v.taskMs + countUpTo(v, n).ms) / 1000) : 0);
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
  }, [code, follow, putTime]);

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
      ...(isPublicRoom(room) && { code }),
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
        .filter(([uid, m]) => uid === user?.uid || now - m.seen < ROOM_STAY_MS)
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
    isPublic: !!room && isPublicRoom(room),
    canSetPublic: !!room && room.owner === user?.uid,
    setPublic(on) {
      if (!code || !user || room?.owner !== user.uid) return;
      getBackend()
        .patchRoomMember(code, user.uid, { open: on || undefined })
        .catch((e) => setError(e.message));
    },
    async create(name, focus, brk, mode = "pomodoro", isPublic = false) {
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
        members: {
          [user.uid]: {
            name: user.name || t("Friend"),
            photoURL: user.photoURL,
            seen: Date.now(),
            ...(isPublic && { open: true }),
          },
        },
        created_at: new Date().toISOString(),
      });
      setError(null);
      setLeftCode(null);
      setProfile({ room_code: c });
    },
    async join(raw) {
      if (!user || code) return false;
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
      setLeftCode(null);
      setProfile({ room_code: c });
      return true;
    },
    async joinPublic(c) {
      if (code) return false;
      // A friend whose page is asleep can still show the button after the room went private or closed.
      const fresh = await getBackend()
        .getRoom(c)
        .catch(() => null);
      if (!fresh || !isPublicRoom(fresh)) return false;
      return api.join(c);
    },
    async leave() {
      if (!code || !user) return;
      const r = roomRef.current;
      const v = readTime(code);
      // The room can be closed already: then its time was counted when that happened, or we only know it now.
      if (v) saveTime(r ? countUpTo(v, Date.now()) : closeRoom(v, Date.now()));
      writeShared(TIME_STORE, null);
      setTaskState(null);
      setAwayCode(null);
      writeRaw(AWAY_STORE, null);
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
      const v = timeNow();
      // At least a minute is saved for what you were on; less carries over to the next.
      if (v) putTime({ ...(v.ms >= 60000 ? saveTime(v) : v), taskMs: 0 });
      setTaskSeconds(0);
      setTaskState(next);
    },
    done,
    away,
    awaySeconds,
    setAway(on) {
      if (!code || on === isAway(code)) return;
      const now = Date.now();
      const v = timeNow();
      // On a break: your time up to now counts. Back: count from now, if the room is counting.
      if (v) putTime({ ...v, since: !on && isCounting(v) ? now : null });
      const since = on ? now : null;
      writeRaw(AWAY_SINCE_STORE, since === null ? null : String(since));
      writeRaw(AWAY_STORE, on ? code : null);
      setAwayCode(on ? code : null);
      setAwaySince(since);
    },
    taskSeconds,
    completeTask() {
      const t = readTask();
      if (!t) return;
      // Everything up to now counts for this one (under a minute isn't saved as a session, but shows here).
      const v = timeNow();
      const spent = v ? saveTime(v) : null;
      if (spent) putTime({ ...spent, taskMs: 0 });
      // What it was before, so Undo can put it back.
      const before = tickOff(t);
      setDone([
        {
          label: t.label,
          courseId: t.courseId,
          minutes: Math.round((spent?.taskMs ?? 0) / 60000),
          at: Date.now(),
          task: t,
          ...before,
        },
        ...done,
      ]);
      setTaskState(null);
    },
    undoDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d) return;
      const t = d.task;
      restore(d);
      setDone(done.filter((x) => x.at !== at));
      // Back to working on it, unless you already picked something else.
      if (t && !readTask()) setTaskState({ ...t, again: false, againPrev: undefined, againChanged: undefined });
    },
    continueDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d?.task) return;
      // Whatever you were on gets its time first, then this one picks up with its earlier minutes.
      const v = timeNow();
      if (v) putTime({ ...(v.ms >= 60000 ? saveTime(v) : v), taskMs: d.minutes * 60000 });
      setTaskSeconds(d.minutes * 60);
      setDone(done.filter((x) => x.at !== at));
      setTaskState({ ...d.task, again: true, againPrev: d.prev ?? null, againChanged: !!d.changed });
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
    // Picked when the room was made.
    setMode: () => {},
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
    flow: r,
    stopAll: () => {},
  };
  return <TimerContext.Provider value={api}>{children}</TimerContext.Provider>;
}
