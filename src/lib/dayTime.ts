import { todayISO } from "./dates";

/**
 * Which day study time belongs to. Timers only know a total, so whenever one stops counting (a pause, a break, the
 * end) the stretch that just ended is added here, cut at midnight. Only the totals per day are kept.
 */
export interface DayTime {
  date: string; // YYYY-MM-DD, local
  ms: number;
  /** When you last studied that day (ms). */
  end: number;
  /** When you were studying, for the day recap: start, end, start, end, … (ms). Missing from older versions of the app. */
  runs?: number[];
}
/** One day's share of a session. */
export interface DayPart {
  date: string;
  minutes: number;
  end: number;
  runs?: number[];
}

/** Stretches closer together than this are kept as one. */
const JOIN_MS = 60000;
function addRun(runs: number[], from: number, to: number) {
  const last = runs.length - 1;
  return last > 0 && from - runs[last] < JOIN_MS ? [...runs.slice(0, last), to] : [...runs, from, to];
}

/** Adds the time from `from` to `to`, cut at every midnight in between. */
export function addStretch(days: DayTime[] | undefined, from: number, to: number): DayTime[] {
  const out = [...(days ?? [])];
  while (from < to) {
    const d = new Date(from);
    // The next local midnight, also on the days the clock changes.
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const stop = Math.min(to, midnight);
    const date = todayISO(d);
    const last = out[out.length - 1];
    // Just before midnight, so the end is still on the day itself.
    const end = Math.min(stop, midnight - 1);
    if (last?.date === date)
      out[out.length - 1] = {
        date,
        ms: last.ms + stop - from,
        end,
        // Time from an older version of the app without them: then the whole piece has none.
        ...(last.runs && { runs: addRun(last.runs, from, end) }),
      };
    else out.push({ date, ms: stop - from, end, runs: [from, end] });
    from = stop;
  }
  return out;
}

/**
 * Divides a session's minutes over the days it was studied on; together they are always exactly `minutes`.
 * Took some off in the review window? You walked away from a running timer, so they come off the end. Added some? They
 * go to the first day. Without `days` (from an older version of the app) it was one stretch that ended at `endedAt`.
 */
export function splitMinutes(minutes: number, days: DayTime[] | undefined, endedAt: number): DayPart[] {
  minutes = Math.round(minutes);
  if (minutes <= 0) return [];
  const list = days?.length ? days : addStretch([], endedAt - minutes * 60000, endedAt);
  let ms = 0;
  let given = 0;
  const parts = list.map((d) => {
    ms += d.ms;
    const m = Math.round(ms / 60000) - given;
    given += m;
    return { date: d.date, minutes: m, end: d.end, ...(d.runs && { runs: d.runs }) };
  });
  if (minutes > given) parts[0].minutes += minutes - given;
  for (let i = parts.length - 1, over = given - minutes; over > 0; i--) {
    const off = Math.min(over, parts[i].minutes);
    parts[i].minutes -= off;
    over -= off;
  }
  return parts.filter((p) => p.minutes > 0);
}
