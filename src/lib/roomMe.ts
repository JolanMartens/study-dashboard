import type { RoomDone, RoomTask } from "@/components/focus/taskFlow";
import type { StudyRoom } from "./backend";
import type { DayTime } from "./dayTime";
import { closeRoom, countUpTo, enterRoom, followRoom, isCounting, type RoomTime } from "./roomTime";

/**
 * Your own side of a study room: what you're working on, your break, what you finished and your unsaved time. Only you
 * see it. It lives in your account (users/{uid}.room_me), so your phone and your laptop show the same timeline and
 * count the same minutes once. roomSession.ts keeps the devices in step; here is what each action changes.
 */
export interface RoomMe {
  code: string;
  /** Goes up with every change: the highest one is the newest. */
  rev: number;
  /** You left the room (on any device). What you finished is kept, for when you come back to it. */
  left: boolean;
  task: RoomTask | null;
  /** On your own break since (ms). */
  away: number | null;
  /** Null until a device has seen the room's timer. */
  time: RoomTime | null;
  /** Newest first. */
  done: RoomDone[];
}

/** Study time that's ready to be saved as a session. */
export interface Saving {
  ms: number;
  days?: DayTime[];
  task: RoomTask | null;
}
/** A break that just ended (ms), for the day recap. */
export interface RoomBreak {
  from: number;
  to: number;
}
/** What an action does to it. Null: nothing to do (anymore). It can run more than once, so it must not do anything else. */
export type RoomChange = (me: RoomMe) => { me: RoomMe; save?: Saving; rest?: RoomBreak } | null;

const KEEP_DONE = 100;
const MINUTE = 60000;

export const freshRoomMe = (code: string, done: RoomDone[] = []): RoomMe => ({
  code,
  rev: 0,
  left: false,
  task: null,
  away: null,
  time: null,
  done,
});

/** Takes the collected time out, to save it for what you're working on. Under a minute isn't worth a session. */
function takeTime(me: RoomMe, v: RoomTime): { time: RoomTime; save?: Saving } {
  return {
    time: { ...v, ms: 0, days: undefined, taskMs: v.taskMs + v.ms },
    save: v.ms >= MINUTE ? { ms: v.ms, days: v.days, task: me.task } : undefined,
  };
}

/** The room's timer changed. `awake` is when this device last followed the room. */
export const follow =
  (r: StudyRoom, now: number, awake: number): RoomChange =>
  (me) => {
    if (!me.time) return { me: { ...me, time: enterRoom(me.code, r, me.away !== null, now) } };
    const v = { ...me.time, at: Math.max(me.time.at, awake) };
    const { next, save } = followRoom(v, r, me.away !== null, now);
    if (next === v) return null;
    // The room's break ended (or was paused): it began one break length before it would end.
    const rest =
      v.phase === "break" && v.ends_at !== null
        ? { from: v.ends_at - r.brk * MINUTE, to: Math.min(now, v.ends_at) }
        : undefined;
    if (!save) return { me: { ...me, time: next }, rest };
    const taken = takeTime(me, next);
    return { me: { ...me, time: taken.time }, save: taken.save };
  };

/** The room is gone. */
export const close =
  (now: number, awake: number): RoomChange =>
  (me) =>
    me.time && { me: { ...me, time: closeRoom({ ...me.time, at: Math.max(me.time.at, awake) }, now) } };

/** Leaving saves what you have. `awake`: the room was already gone, and this is when it was last followed. */
export const leave =
  (now: number, awake?: number): RoomChange =>
  (me) => {
    const v = me.time;
    const counted =
      v && (awake === undefined ? countUpTo(v, now) : closeRoom({ ...v, at: Math.max(v.at, awake) }, now));
    return {
      me: { ...me, left: true, task: null, away: null, time: null },
      save: counted ? takeTime(me, counted).save : undefined,
    };
  };

/** On a break: your time up to now counts. Back: count from now, if the room is counting. */
export const setAway =
  (on: boolean, now: number): RoomChange =>
  (me) => {
    if (on === (me.away !== null)) return null;
    const v = me.time && countUpTo(me.time, now);
    return {
      me: { ...me, away: on ? now : null, time: v && { ...v, since: !on && isCounting(v) ? now : null } },
      rest: me.away !== null ? { from: me.away, to: now } : undefined,
    };
  };

/** Something else from now on, which already took `taskMs`. Less than a minute carries over to it. */
function switchTo(me: RoomMe, task: RoomTask | null, now: number, taskMs = 0): { me: RoomMe; save?: Saving } {
  if (!me.time) return { me: { ...me, task } };
  const v = countUpTo(me.time, now);
  const taken = v.ms >= MINUTE ? takeTime(me, v) : { time: v, save: undefined };
  return { me: { ...me, task, time: { ...taken.time, taskMs } }, save: taken.save };
}
export const setTask =
  (task: RoomTask | null, now: number): RoomChange =>
  (me) =>
    switchTo(me, task, now);

/** Done with `task`. `before` is its status before it was ticked off, for Undo. */
export const complete =
  (task: RoomTask, before: Pick<RoomDone, "prev" | "changed">, now: number): RoomChange =>
  (me) => {
    // Your other device was first.
    if (me.task?.itemId !== task.itemId) return null;
    const taken = me.time && takeTime(me, countUpTo(me.time, now));
    const item: RoomDone = {
      label: task.label,
      courseId: task.courseId,
      minutes: Math.round((taken?.time.taskMs ?? 0) / MINUTE),
      at: now,
      task,
      ...before,
    };
    return {
      me: {
        ...me,
        task: null,
        time: taken && { ...taken.time, taskMs: 0 },
        done: [item, ...me.done].slice(0, KEEP_DONE),
      },
      save: taken?.save,
    };
  };

/** Not done after all: back to working on it, unless you already picked something else. */
export const undoDone =
  (at: number): RoomChange =>
  (me) => {
    const d = me.done.find((x) => x.at === at);
    if (!d) return null;
    const back = d.task && !me.task ? { ...d.task, again: false, againPrev: null, againChanged: false } : me.task;
    return { me: { ...me, task: back, done: me.done.filter((x) => x.at !== at) } };
  };

/** Some more time on a finished one: what you were on gets its time first, then this one goes on where it was. */
export const continueDone =
  (at: number, now: number): RoomChange =>
  (me) => {
    const d = me.done.find((x) => x.at === at);
    if (!d?.task) return null;
    const task: RoomTask = { ...d.task, again: true, againPrev: d.prev ?? null, againChanged: !!d.changed };
    const next = switchTo(me, task, now, d.minutes * MINUTE);
    return { ...next, me: { ...next.me, done: me.done.filter((x) => x.at !== at) } };
  };
