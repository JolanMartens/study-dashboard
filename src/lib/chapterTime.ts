import type { Chapter, Profile, Session } from "./types";

/** Plan settings → Advanced time keeping (default off). */
export const advTime = (profile: Profile | null | undefined) => !!profile?.adv_time;

/** Progress in chapters (the default) or in estimated time. Only means something with advanced time keeping. */
export const progressInTime = (profile: Profile | null | undefined) =>
  advTime(profile) && profile?.progress_unit === "time";

/** The whole estimate of a chapter: time to get it ready plus the extra time to master it. 0 when unset. */
export const chapterEst = (c: Pick<Chapter, "est_ready" | "est_master">) => (c.est_ready ?? 0) + (c.est_master ?? 0);

/**
 * Minutes studied per chapter, from the time the app already tracks: focus timers and the stopwatch started
 * from a planned chapter, and study room sessions where you were "Working on" a chapter.
 */
export function studiedByChapter(sessions: Session[]) {
  const m = new Map<string, number>();
  for (const s of sessions) if (s.chapter_id) m.set(s.chapter_id, (m.get(s.chapter_id) ?? 0) + s.minutes);
  return m;
}

export type TimeSplit = { mastered: number; ready: number; active: number; todo: number; total: number };

/**
 * How far a chapter is, in estimated minutes (same keys as the chapter statuses, so charts can reuse their colors).
 * Mastered counts the whole estimate. Ready counts the ready part, and time studied since then counts toward
 * mastering. To-do and active chapters count the time you studied on them, up to the ready estimate.
 */
export function chapterTimeSplit(c: Chapter, studied: number): TimeSplit {
  const r = c.est_ready ?? 0;
  const m = c.est_master ?? 0;
  const total = r + m;
  const out: TimeSplit = { mastered: 0, ready: 0, active: 0, todo: 0, total };
  if (c.status === "mastered") out.mastered = total;
  else if (c.status === "ready") {
    out.ready = r;
    out.active = Math.min(Math.max(studied - r, 0), m);
  } else out.active = Math.min(studied, r);
  out.todo = total - out.mastered - out.ready - out.active;
  return out;
}

/** The time splits of a list of chapters added up. Chapters without an estimate are counted in `missing`. */
export function timeSplit(chapters: Chapter[], studied: Map<string, number>) {
  const sum: TimeSplit = { mastered: 0, ready: 0, active: 0, todo: 0, total: 0 };
  let missing = 0;
  for (const c of chapters) {
    if (!chapterEst(c)) {
      missing++;
      continue;
    }
    const s = chapterTimeSplit(c, studied.get(c.id) ?? 0);
    sum.mastered += s.mastered;
    sum.ready += s.ready;
    sum.active += s.active;
    sum.todo += s.todo;
    sum.total += s.total;
  }
  return { ...sum, missing };
}

/** Short hours for tight spots: 45m, 2h, 2.5h, 12h. */
export function shortHours(min: number) {
  if (min < 60) return `${Math.round(min)}m`;
  const h = min / 60;
  return `${h >= 10 || Number.isInteger(h) ? Math.round(h) : h.toFixed(1).replace(/\.0$/, "")}h`;
}
