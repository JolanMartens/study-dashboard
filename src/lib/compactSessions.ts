import type { Session } from "./types";

/**
 * Old focus sessions, packed together so the database doesn't grow forever.
 *
 * Sessions older than KEEP_DAYS that share the same day, course, chapter, lesson and hour (by when they ended)
 * become one session with the minutes added up and the efficiency averaged by minutes. Every stat still
 * comes out the same (study time per day, per course, per chapter, per hour of the day, streaks, the
 * heatmap); only the number of separate sessions in months long past goes down.
 */
export const KEEP_DAYS = 90;

export function compactSessions(sessions: Session[], today = new Date()): { keep: Session[]; drop: string[] } {
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - KEEP_DAYS);
  const cut = cutoff.toISOString().slice(0, 10);
  const groups = new Map<string, Session[]>();
  for (const s of sessions) {
    if (!s.date || s.date >= cut) continue;
    const hour = new Date(s.ended_at).getHours();
    const key = [s.date, s.course_id ?? "", s.chapter_id ?? "", s.lesson_id ?? "", isNaN(hour) ? "" : hour].join("|");
    const g = groups.get(key);
    if (g) g.push(s);
    else groups.set(key, [s]);
  }
  const keep: Session[] = [];
  const drop: string[] = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const minutes = g.reduce((a, s) => a + (s.minutes || 0), 0);
    const rated = g.filter((s) => typeof s.efficiency === "number" && s.minutes > 0);
    const ratedMin = rated.reduce((a, s) => a + s.minutes, 0);
    const efficiency = ratedMin
      ? Math.round(rated.reduce((a, s) => a + s.efficiency! * s.minutes, 0) / ratedMin)
      : null;
    const ended_at = g.map((s) => s.ended_at).sort().at(-1)!;
    const [first, ...rest] = g;
    keep.push({ ...first, minutes, ended_at, efficiency });
    drop.push(...rest.map((s) => s.id));
  }
  return { keep, drop };
}
