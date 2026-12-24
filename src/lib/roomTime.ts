import type { StudyRoom } from "./backend";
import { addStretch, type DayTime } from "./dayTime";

/**
 * Your unsaved time in a study room. There's one of these per browser, shared by all its windows: each change of the
 * room's timer is worked in once, by whichever window sees it first, so two windows never count the same minutes.
 */
export interface RoomTime {
  code: string;
  /** Collected, not saved yet. */
  ms: number;
  /** The days `ms` was studied on. */
  days?: DayTime[];
  /** Counting since (null: paused, on a break, or on your own break). */
  since: number | null;
  /** Already saved for what you're working on (the timeline shows this plus the time above). */
  taskMs: number;
  /** The run of the room's timer this belongs to. */
  phase: StudyRoom["phase"];
  ends_at: number | null;
  round: number;
  /** The last moment a window was awake and following the room. */
  at: number;
}
type Run = Pick<StudyRoom, "phase" | "ends_at" | "round">;

/**
 * Nobody looked at the room for longer than this: the laptop slept or the page was closed. (Background tabs still
 * tick once a minute.) What the timer did in between is unknown until the room is read again.
 */
export const GAP_MS = 150000;

export const sameRun = (a: Run, b: Run) => a.phase === b.phase && a.ends_at === b.ends_at && a.round === b.round;
export const isCounting = (r: Pick<Run, "phase" | "ends_at">) =>
  (r.phase === "focus" || r.phase === "free") && r.ends_at !== null;

/** Counts the running time up to `end`. A focus block never counts past its end. */
export function countUpTo(s: RoomTime, end: number): RoomTime {
  if (s.since === null) return s;
  const to = s.phase === "focus" && s.ends_at !== null ? Math.min(end, s.ends_at) : end;
  return {
    ...s,
    ms: s.ms + Math.max(0, to - s.since),
    days: addStretch(s.days, s.since, to),
    since: Math.max(s.since, to),
  };
}

/** When the run in `s` ended, now that the room says `r`. */
function endOf(s: RoomTime, r: StudyRoom | null, now: number) {
  // We were following it live.
  if (now - s.at <= GAP_MS || s.ends_at === null) return now;
  // It ended while we weren't looking: work out when, else count until we last looked.
  let end = s.at;
  if (r && r.round === s.round && r.phase === s.phase && r.ends_at === null) {
    // Paused: the room remembers what the timer read.
    end = s.phase === "free" ? s.ends_at + r.remaining * 1000 : s.ends_at - r.remaining * 1000;
  } else if (s.phase === "focus") {
    end =
      r && r.phase === "break" && r.ends_at !== null && r.round === s.round + 1
        ? r.ends_at - r.brk * 60000 // the break started when the focus block ended (or was skipped)
        : s.ends_at;
  }
  return Math.min(now, Math.max(s.at, end));
}

/**
 * The room's timer changed (started, paused, stopped, next phase). `save` says the collected time belongs to a run
 * that's over, so it should be saved now.
 */
export function followRoom(s: RoomTime, r: StudyRoom, away: boolean, now: number): { next: RoomTime; save: boolean } {
  if (sameRun(s, r)) return { next: s, save: false };
  const counted = countUpTo(s, endOf(s, r, now));
  return {
    next: {
      ...counted,
      since: isCounting(r) && !away ? now : null,
      phase: r.phase,
      ends_at: r.ends_at,
      round: r.round,
      at: now,
    },
    save: s.phase !== "break" && (s.phase !== r.phase || s.round !== r.round),
  };
}

/** The room is gone: count until it closed (or until we last saw it). */
export function closeRoom(s: RoomTime, now: number): RoomTime {
  return { ...countUpTo(s, endOf(s, null, now)), since: null, ends_at: null };
}

/** You're in a room this browser has no time for yet: count from now. */
export function enterRoom(code: string, r: StudyRoom, away: boolean, now: number): RoomTime {
  return {
    code,
    ms: 0,
    since: isCounting(r) && !away ? now : null,
    taskMs: 0,
    phase: r.phase,
    ends_at: r.ends_at,
    round: r.round,
    at: now,
  };
}
