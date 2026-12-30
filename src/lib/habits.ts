import { parseISO, todayISO } from "./dates";
import type { Habit } from "./types";

/** Ticked habits per day: { "2026-01-31": [habit id, ...] }. */
export type HabitLog = Record<string, string[]>;

/** How long ticks are kept: a bit over a year, so the yearly stats are complete. */
export const HABIT_HISTORY_DAYS = 400;

/** Calendar steps, so a day is never skipped when the clock changes. */
export function addDays(date: string, n: number) {
  const d = parseISO(date);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

/** Monday = 0 … Sunday = 6. */
export const weekdayOf = (date: string) => (parseISO(date).getDay() + 6) % 7;
export const mondayOf = (date: string) => addDays(date, -weekdayOf(date));

export function daysFrom(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Times a week you want to do it; 7 (or missing) is every day. */
export const goalOf = (h: Habit) => Math.max(1, Math.min(7, h.goal ?? 7));

export const isDone = (log: HabitLog, date: string, id: string) => !!log[date]?.includes(id);

/** Adds or removes a tick, and drops days that are older than what is kept. */
export function toggleHabit(log: HabitLog, date: string, id: string, today: string): HabitLog {
  const next = { ...log };
  next[date] = isDone(log, date, id) ? log[date].filter((x) => x !== id) : [...(log[date] ?? []), id];
  const cutoff = addDays(today, -HABIT_HISTORY_DAYS);
  for (const d of Object.keys(next)) if (d < cutoff || next[d].length === 0) delete next[d];
  return next;
}

/** The day a habit starts counting: when it was added, or its first tick if that's earlier. Null: nothing yet. */
export function habitStart(log: HabitLog, h: Habit): string | null {
  let first: string | null = h.created ?? null;
  for (const d of Object.keys(log)) if (log[d].includes(h.id) && (!first || d < first)) first = d;
  return first;
}

export const weekCount = (log: HabitLog, monday: string, id: string) =>
  daysFrom(monday, addDays(monday, 6)).filter((d) => isDone(log, d, id)).length;

export interface HabitStreak {
  now: number;
  best: number;
  unit: "day" | "week";
}

/**
 * A daily habit counts days in a row; one for a few times a week counts the weeks in a row that reached its goal.
 * Today (or this week) never breaks a streak: it isn't over yet.
 */
export function habitStreak(log: HabitLog, h: Habit, today: string): HabitStreak {
  const goal = goalOf(h);
  const unit = goal === 7 ? "day" : "week";
  const start = habitStart(log, h);
  if (!start) return { now: 0, best: 0, unit };
  const step = unit === "day" ? 1 : 7;
  const last = unit === "day" ? today : mondayOf(today);
  let run = 0;
  let best = 0;
  for (let d = unit === "day" ? start : mondayOf(start); d <= last; d = addDays(d, step)) {
    const ok = unit === "day" ? isDone(log, d, h.id) : weekCount(log, d, h.id) >= goal;
    if (ok) run++;
    else if (d !== last) run = 0;
    best = Math.max(best, run);
  }
  return { now: run, best, unit };
}

/** What counts today: every daily habit, plus the others once they're ticked (they may also be a rest day). */
export function todayProgress(log: HabitLog, habits: Habit[], today: string) {
  const due = habits.filter((h) => goalOf(h) === 7 || isDone(log, today, h.id));
  return { done: due.filter((h) => isDone(log, today, h.id)).length, total: due.length };
}

/** Ticks and how many there should have been, between two days. Today only counts once it's ticked. */
function tally(log: HabitLog, h: Habit, from: string, to: string, today: string) {
  const start = habitStart(log, h);
  if (!start) return { done: 0, expected: 0 };
  const end = to >= today ? (isDone(log, today, h.id) ? today : addDays(today, -1)) : to;
  const days = daysFrom(start > from ? start : from, end);
  return { done: days.filter((d) => isDone(log, d, h.id)).length, expected: (days.length * goalOf(h)) / 7 };
}

/**
 * How much of the goal was reached, 0 to 1, for one or more habits together. Null: nothing to measure yet.
 * Doing one habit more often than its goal doesn't make up for another one.
 */
export function completion(log: HabitLog, habits: Habit[], from: string, to: string, today: string): number | null {
  let done = 0;
  let expected = 0;
  for (const h of habits) {
    const c = tally(log, h, from, to, today);
    done += Math.min(c.done, c.expected);
    expected += c.expected;
  }
  return expected ? done / expected : null;
}

export const tickCount = (log: HabitLog, habits: Habit[], from: string, to: string) =>
  daysFrom(from, to).reduce((n, d) => n + habits.filter((h) => isDone(log, d, h.id)).length, 0);

/** Days on which every daily habit was ticked (or every habit, when none of them is daily). */
export function perfectDays(log: HabitLog, habits: Habit[], from: string, to: string) {
  const daily = habits.filter((h) => goalOf(h) === 7);
  const list = (daily.length ? daily : habits).map((h) => ({ id: h.id, start: habitStart(log, h) }));
  return daysFrom(from, to).filter((d) => {
    const active = list.filter((h) => h.start && h.start <= d);
    return active.length > 0 && active.every((h) => isDone(log, d, h.id));
  }).length;
}

/** The share of the habits you had on a day that you ticked. */
export function dayShare(log: HabitLog, starts: { id: string; start: string | null }[], date: string) {
  const active = starts.filter((h) => h.start && h.start <= date);
  return { done: active.filter((h) => isDone(log, date, h.id)).length, total: active.length };
}

/** For Monday to Sunday: how often that day was ticked, 0 to 1 (null when it hasn't come by yet). */
export function weekdayShares(log: HabitLog, habits: Habit[], from: string, today: string): (number | null)[] {
  const done = Array(7).fill(0);
  const total = Array(7).fill(0);
  for (const h of habits) {
    const start = habitStart(log, h);
    if (!start) continue;
    for (const d of daysFrom(start > from ? start : from, today)) {
      const ok = isDone(log, d, h.id);
      if (d === today && !ok) continue;
      total[weekdayOf(d)]++;
      if (ok) done[weekdayOf(d)]++;
    }
  }
  return done.map((n, i) => (total[i] ? n / total[i] : null));
}

export interface HabitPeriod {
  from: string;
  to: string;
}

/** The last `n` weeks (Monday to Sunday), oldest first, ending with this one. */
export function lastWeeks(n: number, today: string): HabitPeriod[] {
  const monday = mondayOf(today);
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(monday, (i - n + 1) * 7);
    return { from, to: addDays(from, 6) };
  });
}

/** The last 12 calendar months, oldest first, ending with this one. */
export function lastMonths(today: string): HabitPeriod[] {
  const now = parseISO(today);
  return Array.from({ length: 12 }, (_, i) => ({
    from: todayISO(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)),
    to: todayISO(new Date(now.getFullYear(), now.getMonth() - 10 + i, 0)),
  }));
}
