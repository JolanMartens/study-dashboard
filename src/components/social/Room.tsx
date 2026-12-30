"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useItemStatus, type TaskFlow } from "../focus/taskFlow";
import { LIVE_MAX_MS, ONLINE_MS, ROOM_STAY_MS } from "@/lib/presence";
import { useData } from "@/lib/data";
import { keepBeating } from "@/lib/beat";
import { getBackend, isPublicRoom, type StudyRoom } from "@/lib/backend";
import { askConfirm } from "@/components/Dialogs";
import { useSaveBreak, useSaveSession } from "@/components/focus/SessionReview";
import { GAP_MS, countUpTo, sameRun } from "@/lib/roomTime";
import * as me from "@/lib/roomMe";
import { markAwake, readAwake, useRoomSession, type RoomResult } from "@/lib/roomSession";
import {
  TimerContext,
  timerOverride,
  useTimer,
  useTimerSettings,
  type TimerApi,
} from "@/components/focus/TimerProvider";
import { t } from "@/lib/i18n";
import { askNotifications, timeUp, wakeAt } from "@/lib/alarm";

/**
 * Study rooms: friends share one focus timer (Pomodoro) or one free timer that counts up. The room lives in the database
 * (rooms/{code}); everyone in it sees the same countdown and anyone in the
 * room can start, pause or skip. Each person's focus time is saved in their
 * own account, like the normal focus timer. What you're working on there, your
 * break and your timeline are yours alone, on all your devices (lib/roomMe.ts).
 */

/** No sign of life for this long: their page is closed or asleep (an open one sends one every 10 minutes). */
const HERE_MS = ONLINE_MS;

/** Someone skipped to the next phase. When the time is up you get the alarm instead (lib/alarm.ts). */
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
  /** To the next phase, for everyone. Asks first when that ends the others' focus block. */
  skip: () => void;
  setLengths: (focus: number, brk: number) => void;
  /** Free timer: asks first, then everyone's time is saved and the timer goes back to 0:00. */
  stop: () => void;
}

/** A window you're not looking at lets the one you're using (maybe your phone) go first: that one asks how it went. */
const HIDDEN_WAIT_MS = 3000;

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
  const saveBreak = useSaveBreak();
  const profileCode = profile?.room_code ?? null;
  const [session, view] = useRoomSession(user?.uid);
  // Left on another device: this one's profile doesn't know yet, but you aren't in the room anymore.
  const code = profileCode === view.leftCode ? null : profileCode;
  const mine = view.me && view.me.code === code && !view.me.left ? view.me : null;
  const ready = !!code && view.ready;
  const task = mine?.task ?? null;
  const time = mine?.time ?? null;
  const done = mine?.done ?? [];
  const awaySince = mine?.away ?? null;
  const away = awaySince !== null;
  const [room, setRoom] = useState<StudyRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const awaySeconds = away && awaySince ? Math.max(0, Math.floor((now - awaySince) / 1000)) : 0;
  // Seconds on what you're working on now: its saved time, plus the room time collected since.
  const taskSeconds = task && time ? Math.floor((time.taskMs + countUpTo(time, now).ms) / 1000) : 0;
  const roomRef = useRef<StudyRoom | null>(null);
  const [timerCfg] = useTimerSettings();
  const soundRef = useRef(true);
  useEffect(() => {
    soundRef.current = timerCfg.sound !== false;
  }, [timerCfg.sound]);
  /** The room we know is up to date (see check). */
  const [checked, setChecked] = useState<string | null>(null);
  const timeRef = useRef(time);
  useEffect(() => {
    timeRef.current = time;
  }, [time]);
  const checkedRef = useRef(checked);
  useEffect(() => {
    checkedRef.current = checked;
  }, [checked]);

  const saveTime = useCallback(
    (r: RoomResult | undefined) => {
      const s = r?.save;
      if (r?.rest) saveBreak(r.rest.from, r.rest.to);
      if (s) saveSession(Math.round(s.ms / 60000), s.task?.courseId ?? null, "room", s.task, s.days);
    },
    [saveSession, saveBreak],
  );
  /** Changes your side of the room, on all your devices. The one that gets it done saves the time. */
  const change = useCallback(
    async (what: me.RoomChange) => {
      if (code && session) saveTime(await session.change(code, what));
    },
    [code, session, saveTime],
  );

  // What your other devices do in this room.
  useEffect(() => {
    if (profileCode && session) return session.watch(profileCode);
  }, [profileCode, session]);

  // Counts your unsaved room time on the leaderboard right away.
  useEffect(() => {
    if (!time) return setLive("room", null);
    setLive("room", {
      ms: time.ms,
      ...(time.days && { days: time.days.map(({ date, ms }) => ({ date, ms })) }),
      since: time.since,
      until: time.since && (time.phase === "focus" ? time.ends_at : time.since + LIVE_MAX_MS),
    });
  }, [time, setLive]);

  // Work in what the room's timer did (people coming and going don't matter for your time). Whichever device or window
  // gets there first does it; the others then see it's done.
  const behind = !!room && ready && checked === code && !(time && sameRun(time, room));
  const run = room && JSON.stringify([room.phase, room.ends_at, room.round]);
  useEffect(() => {
    const r = roomRef.current;
    if (!behind || !r || !code) return;
    const n = Date.now();
    const awake = readAwake(code);
    const go = () => void change(me.follow(r, n, awake));
    if (document.visibilityState === "visible") return go();
    const tk = setTimeout(go, HIDDEN_WAIT_MS);
    return () => clearTimeout(tk);
  }, [behind, run, code, change]);

  /**
   * Reads the room on the server. After opening the app or waking up, this browser can still have an old copy of it,
   * and working that in would undo what your other device already counted.
   */
  const check = useCallback(
    async (code: string) => {
      const awake = readAwake(code);
      const fresh = await getBackend()
        .getRoom(code)
        .catch(() => null); // offline: asked again later
      if (!fresh || !roomRef.current) return;
      const n = Date.now();
      const cur = timeRef.current;
      if (!cur || !sameRun(cur, fresh)) void change(me.follow(fresh, n, awake));
      markAwake(code, n);
      roomRef.current = fresh;
      setRoom(fresh);
      setChecked(code);
    },
    [change],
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
          if (!prev) void check(code);
          if (prev && prev.phase !== r.phase && prev.phase !== "free" && r.phase !== "free") {
            // Another computer's clock can be a little ahead of this one.
            if (prev.ends_at && Date.now() >= prev.ends_at - 2000) timeUp(prev.phase, prev.ends_at, soundRef.current);
            else chime();
          }
        } else if (prev) {
          void change(me.close(Date.now(), readAwake(code)));
        }
        setRoom(r);
        setError(r ? null : t("This room was closed."));
      },
      (e) => setError(e.message),
    );
    return () => {
      off();
      roomRef.current = null;
      setChecked(null);
    };
  }, [code, user, change, check]);

  // Say "I'm here" now and then, so others see who is in the room. Going on a break, coming back or a new name or
  // picture goes out right away.
  const myName = user?.name || t("Friend");
  const myPhoto = user?.photoURL ?? null;
  const myUid = user?.uid;
  useEffect(() => {
    // Not before we know whether you're on a break.
    if (!code || !myUid || !ready) return;
    const sig = JSON.stringify([code, myUid, away, myName, myPhoto && myPhoto.length + myPhoto.slice(-40)]);
    return keepBeating("beat-room", sig, () =>
      getBackend()
        // Only these fields: whether your room is public has to stay as it is.
        .patchRoomMember(code, myUid, {
          name: myName,
          photoURL: myPhoto,
          seen: Date.now(),
          away: away || undefined,
        }),
    );
  }, [code, myUid, myName, myPhoto, away, ready]);

  // Tick, and move to the next phase when the time is up (only one person's write wins).
  const endsAt = room?.ends_at ?? null;
  const timed = !!room && room.phase !== "free";
  useEffect(() => {
    if (!code) return;
    let asked = Date.now(); // opening it asks too
    const tick = () => {
      const n = Date.now();
      setNow(n);
      const r = roomRef.current;
      if (r) {
        if (checkedRef.current === code && n - readAwake(code) <= GAP_MS) markAwake(code, n);
        else if (n - asked > 10000) {
          // Just woke up: the timer may have been stopped meanwhile, so ask before counting that time.
          asked = n;
          void check(code);
        }
      }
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
    };
    const id = setInterval(tick, 1000);
    const cancel = timed && endsAt ? wakeAt(endsAt, tick) : undefined;
    return () => {
      clearInterval(id);
      cancel?.();
    };
  }, [code, check, timed, endsAt]);

  const running = !!room?.ends_at;
  const free = room?.phase === "free";

  // Friends see you under "Studying right now" while you're in a room (with its name and what the timer does).
  const statusCourse = courses.find((c) => c.id === task?.courseId)?.name ?? null;
  useEffect(() => {
    // Still loading, or left on another device: then this one can't say anything about it.
    if (code ? !room && !error : profileCode) return setRoomStatus(undefined);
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
  }, [code, profileCode, room, error, away, statusCourse, setRoomStatus]);
  useEffect(() => () => setRoomStatus(undefined), [setRoomStatus]);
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

  /**
   * Asks before ending what everyone is doing: they all get their time saved and the "How long did you study?" window.
   * Here and not at the buttons, so no button can forget it. False too if it ended by itself while the question was open.
   */
  const askForAll = async (title: string, body: string, ok: string) => {
    const asked = roomRef.current;
    const yes = await askConfirm(title, { body, ok, danger: true, big: true });
    const r = roomRef.current;
    return yes && !!r && !!asked && r.phase === asked.phase && r.round === asked.round;
  };
  const others = here.filter((m) => m.uid !== user?.uid).length;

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
      askNotifications();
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
      saveTime(await session?.enter(c));
      setProfile({ room_code: c });
    },
    async join(raw) {
      if (!user || code) return false;
      askNotifications();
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
      saveTime(await session?.enter(c));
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
      // The room can be closed already: then its time was counted when that happened, or we only know it now.
      const saved = change(me.leave(Date.now(), r ? undefined : readAwake(code)));
      setProfile({ room_code: null, room_invite: null });
      setRoom(null);
      await saved;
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
      askNotifications();
      if (room.phase === "free") return update({ ends_at: Date.now() - room.remaining * 1000 });
      update({ ends_at: Date.now() + room.remaining * 1000 });
    },
    pause() {
      if (!room?.ends_at) return;
      if (room.phase === "free")
        return update({ ends_at: null, remaining: Math.max(0, Math.floor((Date.now() - room.ends_at) / 1000)) });
      update({ ends_at: null, remaining: Math.max(1, Math.round((room.ends_at - Date.now()) / 1000)) });
    },
    async stop() {
      if (!room || room.phase !== "free") return;
      const sure = await askForAll(
        t("End the session for everyone?"),
        others
          ? t(
              "This stops the timer for all {n} people in the room, not just for you, and ends everyone's session. Only want to stop yourself? Press Cancel, then Save & leave in the room on the Friends page.",
              { n: others + 1 },
            )
          : t(
              "This stops the room's timer and saves your time. Want to keep the room open? Press Save & leave instead.",
            ),
        others ? t("End it for everyone ({n} people)", { n: others + 1 }) : t("End for everyone"),
      );
      if (sure) update({ ends_at: null, remaining: 0, round: room.round + 1 });
    },
    async skip() {
      if (!room || room.phase === "free") return;
      if (
        room.phase === "focus" &&
        others &&
        !(await askForAll(
          t("End the focus block for everyone?"),
          t(
            "This ends the focus block for all {n} people in the room, not just for you, and starts everyone's break. Only want a break yourself? Press Cancel, then My break in the room.",
            { n: others + 1 },
          ),
          t("Start the break for everyone ({n} people)", { n: others + 1 }),
        ))
      )
        return;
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
    setTask: (next) => void change(me.setTask(next, Date.now())),
    done,
    away,
    awaySeconds,
    setAway: (on) => void change(me.setAway(on, Date.now())),
    taskSeconds,
    completeTask() {
      // Ticked off here, once. What it was before goes along, so Undo can put it back.
      if (task) void change(me.complete(task, tickOff(task), Date.now()));
    },
    undoDone(at) {
      const d = done.find((x) => x.at === at);
      if (!d) return;
      restore(d);
      void change(me.undoDone(at));
    },
    continueDone: (at) => void change(me.continueDone(at, Date.now())),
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

  // The same wrapper as in a room: another one would make the whole app start over when you join or leave.
  if (!inRoom) return <TimerContext.Provider value={own}>{children}</TimerContext.Provider>;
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
    restart: r.pause,
    canRestart: false,
    skip: r.skip,
    setCourse: () => {},
    startLinked: (l) => {
      // Play on a planned block or task: work on it in the room, and start the room timer if it's stopped.
      r.setTask({ ...l, kind: tasks.some((t) => t.id === l.itemId) ? "task" : "block" });
      if (!r.running) r.start();
    },
    // Only what you're working on: its time so far is saved, the room's timer keeps going. Never the room itself, or a
    // second tap would end everyone's session.
    stop: () => {
      if (r.task) r.setTask(null);
    },
    room: { name: room.name },
    flow: r,
    stopAll: () => {},
  };
  return <TimerContext.Provider value={api}>{children}</TimerContext.Provider>;
}
