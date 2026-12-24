import { todayISO } from "./dates";
import type { LiveTime, PublicProfile } from "./backend";
import type { Context, PlanBlock, Session, Task } from "./types";
import { t } from "@/lib/i18n";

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
export function streak(
  sessions: Session[],
  tasks: Task[],
  minMinutes = 1,
  countTasks = true,
  /** Planner blocks: a ticked-off study block (not sport) counts for its day, like a finished task. */
  blocks: PlanBlock[] = [],
) {
  const active = new Set<string>();
  const perDay = new Map<string, number>();
  sessions.forEach((s) => perDay.set(s.date, (perDay.get(s.date) ?? 0) + s.minutes));
  perDay.forEach((m, d) => m >= minMinutes && active.add(d));
  if (countTasks) {
    tasks.forEach((t) => t.completed_at && active.add(todayISO(new Date(t.completed_at))));
    const today = todayISO();
    blocks.forEach((b) => b.done && b.kind !== "sport" && b.date <= today && active.add(b.date));
  }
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
  if (m < 60) return t("{m} min", { m: m });
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/** Tasks in a Sport / exercise context. They live in your planner but never count as studying. */
export function isSportTask(t: Pick<Task, "context_id">, contexts: Context[]) {
  return !!t.context_id && contexts.some((c) => c.id === t.context_id && c.type === "sport");
}
/** Your tasks without the sport ones, for anything that counts study work. */
export function studyTasks(tasks: Task[], contexts: Context[]) {
  const sport = new Set(contexts.filter((c) => c.type === "sport").map((c) => c.id));
  return sport.size ? tasks.filter((t) => !t.context_id || !sport.has(t.context_id)) : tasks;
}
/** A planner block that is exercise: a sport block, or a block made from a sport task. */
export function isSportBlock(b: PlanBlock, tasks: Task[], contexts: Context[]) {
  if (b.kind === "sport") return true;
  if (!b.task_id) return false;
  const t = tasks.find((x) => x.id === b.task_id);
  return !!t && isSportTask(t, contexts);
}

/** Average efficiency (0-100) of sessions you rated, weighted by their length; null if none are rated. */
export function avgEfficiency(sessions: Session[]) {
  let w = 0;
  let sum = 0;
  for (const s of sessions)
    if (s.efficiency != null) {
      w += s.minutes;
      sum += s.minutes * s.efficiency;
    }
  return w ? sum / w : null;
}

/** Red (0%) through yellow to green (100%). */
export function efficiencyColor(pct: number) {
  const hue = Math.round(Math.max(0, Math.min(100, pct)) * 1.2);
  return `hsl(${hue} 70% 45%)`;
}

/** "45m", "2h", "1h 30m": short, for estimates. */
export function formatEst(m: number) {
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
}

/** The longest run of days in a row in a set of active days (YYYY-MM-DD). */
export function longestStreak(activeDays: Set<string>) {
  const days = [...activeDays].sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = new Date(d + "T12:00").getTime();
    run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

/**
 * A friend's numbers as they are now. Their summary is only rewritten when they use the app, so a friend
 * who last studied on Sunday would otherwise still show last week's time on Monday, and yesterday's
 * "today" minutes all day long. Anything older than the period it counts is treated as 0.
 */
export function freshFriendStats<
  T extends {
    weekMinutes: number;
    todayMinutes?: number;
    live?: LiveTime[];
    streak: number;
    updated_at?: string;
  },
>(p: T, now = new Date()): T {
  if (!p.updated_at) return p;
  const at = new Date(p.updated_at);
  if (Number.isNaN(at.getTime())) return p;
  const day = todayISO(at);
  const today = todayISO(now);
  const yesterday = todayISO(new Date(now.getTime() - DAY));
  return {
    ...p,
    weekMinutes: at < weekStart(now) ? 0 : p.weekMinutes,
    todayMinutes: day === today ? p.todayMinutes : 0,
    // A timer they left paused on another day isn't today's time.
    ...(p.live && day !== today ? { live: p.live.filter((l) => l.since) } : {}),
    // A streak survives until a whole day is missed: last seen yesterday still counts, older doesn't.
    streak: day === today || day === yesterday ? p.streak : 0,
  };
}

/** Whole minutes on running timers that aren't saved as a session yet. */
export function liveMinutes(live: LiveTime[], now = Date.now()) {
  const ms = live.reduce(
    (a, l) => a + Math.max(0, l.ms + (l.since ? Math.max(0, Math.min(now, l.until ?? now) - l.since) : 0)),
    0,
  );
  return Math.floor(ms / 60000);
}

/** The part of `liveMinutes` studied since `from` (a midnight). */
function liveMinutesSince(live: LiveTime[], from: Date, now: number) {
  const start = from.getTime();
  const date = todayISO(from);
  const ms = live.reduce((a, l) => {
    const to = Math.min(now, l.until ?? now);
    const all = l.ms + (l.since ? Math.max(0, to - l.since) : 0);
    const collected = l.days ? l.days.reduce((b, d) => b + (d.date >= date ? d.ms : 0), 0) : l.ms;
    const running = l.since ? Math.max(0, to - Math.max(l.since, start)) : 0;
    // Never more than there is, or than fits between then and now.
    return a + Math.max(0, Math.min(all, collected + running, now - start));
  }, 0);
  return Math.floor(ms / 60000);
}

/** Someone's numbers with the time they're studying right now on top (for the leaderboard). */
export function withLiveTime<T extends { weekMinutes: number; todayMinutes: number }>(
  p: T & Partial<Pick<PublicProfile, "live" | "studying">>,
  now = Date.now(),
): T {
  // An older version of the app doesn't share its unsaved time, but its own timer says since when it runs.
  const s = p.studying;
  const live = p.live ?? (s ? [{ ms: 0, since: new Date(s.since).getTime(), until: new Date(s.until).getTime() }] : []);
  if (!liveMinutes(live, now)) return p;
  const at = new Date(now);
  const midnight = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  return {
    ...p,
    weekMinutes: p.weekMinutes + liveMinutesSince(live, weekStart(at), now),
    todayMinutes: p.todayMinutes + liveMinutesSince(live, midnight, now),
  };
}
