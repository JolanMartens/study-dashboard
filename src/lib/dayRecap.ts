import { parseISO } from "./dates";
import type { Session } from "./types";

/**
 * What a day looked like, minute by minute, for the day recap on the Stats page: studying, on a break, or nothing.
 *
 * Breaks are the ones you took with a timer (a Pomodoro break, "My break", a study room's break). A timer that was off
 * for a short while between studying counts as a break too, also when it was only paused.
 */

/** Breaks shorter than this aren't worth saving; longer than MAX you didn't come back from. */
export const MIN_BREAK_MS = 60000;
export const MAX_BREAK_MS = 2 * 3600000;
/** Up to this many minutes without a timer between studying counts as a break. */
export const SHORT_GAP = 15;

export type Kind = "study" | "break" | "none";
/** A stretch of the day, in minutes since midnight. */
export interface Part {
  kind: Kind;
  from: number;
  to: number;
}
export interface DayRecap {
  /** From the first to the last thing you did, without holes. Empty if nothing has a known time. */
  parts: Part[];
  /** Everything you studied that day, the same number as everywhere else. */
  studied: number;
  onBreak: number;
  nothing: number;
  /** Studied, but added by hand, so nobody knows when. */
  byHand: number;
}

const DAY = 1440;

/** A session's study stretches, as [start, end] in ms. */
function stretchesOf(s: Session): [number, number][] {
  const end = new Date(s.ended_at).getTime();
  const need = s.minutes * 60000;
  const runs = s.runs;
  // From an older version of the app, or its end was edited since: one piece up to the end.
  if (!runs?.length || Math.abs(runs[runs.length - 1] - end) > 60000) return [[end - need, end]];
  const out: [number, number][] = [];
  let left = need;
  // Took time off afterwards? It comes off the end, like everywhere else.
  for (let i = 0; i + 1 < runs.length && left > 0; i += 2) {
    const len = Math.min(left, runs[i + 1] - runs[i]);
    out.push([runs[i], runs[i] + len]);
    left -= len;
  }
  // More time than the timer counted: you started earlier. Under a minute is only rounding.
  if (left > 60000) out[0][0] -= left;
  return out;
}

export function dayRecap(sessions: Session[], date: string): DayRecap {
  const start = parseISO(date).getTime();
  const next = parseISO(date);
  next.setDate(next.getDate() + 1);
  const stop = next.getTime();
  // The clock's own minutes, so it's also right on the days the clock changes.
  const minuteOf = (ms: number) => {
    if (ms <= start) return 0;
    if (ms >= stop - 1000) return DAY;
    const d = new Date(ms);
    return Math.round(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60);
  };
  /** 0: nothing, 1: break, 2: studying. */
  const day = new Uint8Array(DAY);
  const paint = (from: number, to: number, v: number) => {
    if (to <= start || from >= stop) return;
    for (let i = minuteOf(from); i < minuteOf(to); i++) if (day[i] < v) day[i] = v;
  };
  let studied = 0;
  let byHand = 0;
  for (const s of sessions) {
    for (let i = 0; s.breaks && i + 1 < s.breaks.length; i += 2) paint(s.breaks[i], s.breaks[i + 1], 1);
    if (s.date !== date) continue;
    studied += s.minutes;
    if (s.added) byHand += s.minutes;
    else for (const [from, to] of stretchesOf(s)) paint(from, to, 2);
  }

  // From the first to the last time you studied.
  const first = day.indexOf(2);
  const last = day.lastIndexOf(2);
  const parts: Part[] = [];
  if (first >= 0)
    for (let i = first; i <= last; i++) {
      const kind: Kind = day[i] === 2 ? "study" : day[i] === 1 ? "break" : "none";
      const p = parts[parts.length - 1];
      if (p?.kind === kind) p.to = i + 1;
      else parts.push({ kind, from: i, to: i + 1 });
    }
  // A short hole is a break as well; it can grow together with the one next to it.
  const joined: Part[] = [];
  for (const p of parts) {
    const kind = p.kind === "none" && p.to - p.from <= SHORT_GAP ? "break" : p.kind;
    const before = joined[joined.length - 1];
    if (before?.kind === kind) before.to = p.to;
    else joined.push({ ...p, kind });
  }
  const sum = (k: Kind) => joined.reduce((a, p) => a + (p.kind === k ? p.to - p.from : 0), 0);
  return { parts: joined, studied, onBreak: sum("break"), nothing: sum("none"), byHand };
}

/** Minutes of one kind between two moments of the day. */
export const minutesIn = (parts: Part[], kind: Kind, from: number, to: number) =>
  parts.reduce((a, p) => a + (p.kind === kind ? Math.max(0, Math.min(to, p.to) - Math.max(from, p.from)) : 0), 0);

/** The day in blocks: studying with its breaks, and the holes in between. */
export interface Block {
  from: number;
  to: number;
  nothing: boolean;
  parts: Part[];
}
export function blocksOf(parts: Part[]): Block[] {
  const out: Block[] = [];
  for (const p of parts) {
    const nothing = p.kind === "none";
    const b = out[out.length - 1];
    if (b && !nothing && !b.nothing) {
      b.to = p.to;
      b.parts.push(p);
    } else out.push({ from: p.from, to: p.to, nothing, parts: [p] });
  }
  return out;
}
