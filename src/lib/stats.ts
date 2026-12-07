import { todayISO } from "./dates";
import type { Session, Task } from "./types";

const DAY = 86400000;
export const dayISO = (offset: number) => todayISO(new Date(Date.now() + offset * DAY));

/** Monday of the week that contains `date` (weeks start on Monday, like in Belgium). */
export function weekStart(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - dow);
  return d;
}

export function minutesOn(sessions: Session[], date: string) {
  return sessions.filter((s) => s.date === date).reduce((a, s) => a + s.minutes, 0);
}

export function weekMinutes(sessions: Session[], start = weekStart()) {
  const from = todayISO(start);
  const to = todayISO(new Date(start.getTime() + 6 * DAY));
  return sessions.filter((s) => s.date >= from && s.date <= to).reduce((a, s) => a + s.minutes, 0);
}

/**
 * Days in a row with at least `minMinutes` of focus (or a finished task, if countTasks).
 * Today still counts as "in progress": the streak isn't broken until a full day is missed.
 */
export function streak(sessions: Session[], tasks: Task[], minMinutes = 1, countTasks = true) {
  const active = new Set<string>();
  const perDay = new Map<string, number>();
  sessions.forEach((s) => perDay.set(s.date, (perDay.get(s.date) ?? 0) + s.minutes));
  perDay.forEach((m, d) => m >= minMinutes && active.add(d));
  if (countTasks) tasks.forEach((t) => t.completed_at && active.add(todayISO(new Date(t.completed_at))));
  let n = 0;
  let offset = active.has(dayISO(0)) ? 0 : -1;
  while (active.has(dayISO(offset))) {
    n++;
    offset--;
  }
  return { days: n, today: active.has(dayISO(0)), activeDays: active };
}

export function formatMinutes(m: number) {
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}
