import { todayISO } from "./dates";
import { streak, studyTasks } from "./stats";
import type { Context, Course, PlanBlock, Session, Task } from "./types";
import { t } from "@/lib/i18n";

/** What a phone's Home screen widget gets through your private widget link: study minutes, nothing else. */
export interface WidgetFeed {
  v: 1;
  /** The first of the 14 days in `days`; the last one is today. */
  from: string;
  /** Minutes studied per day, oldest first. */
  days: number[];
  /** The same 14 days per course, only for courses you studied in that time. */
  courses: { name: string; days: number[] }[];
  streak: number;
  /** The last day the streak counts: today, or yesterday while today is still open. */
  streakDay: string;
}

/** This week and last week always fit in two weeks. */
const DAYS = 14;

export function buildWidgetFeed(
  s: { sessions: Session[]; courses: Course[]; tasks: Task[]; contexts: Context[]; blocks: PlanBlock[] },
  now = new Date(),
): WidgetFeed {
  const dates = Array.from({ length: DAYS }, (_, i) =>
    todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i))),
  );
  const at = new Map(dates.map((d, i) => [d, i]));
  const days = dates.map(() => 0);
  const perCourse = new Map<string | null, number[]>();
  for (const x of s.sessions) {
    const i = at.get(x.date);
    if (i === undefined) continue;
    days[i] += x.minutes;
    const own = perCourse.get(x.course_id) ?? dates.map(() => 0);
    own[i] += x.minutes;
    perCourse.set(x.course_id, own);
  }
  const names = new Map(s.courses.map((c) => [c.id, c.name]));
  // Sessions without a course, or from a deleted one, count together as "Other".
  const byName = new Map<string, number[]>();
  perCourse.forEach((mins, id) => {
    const name = ((id && names.get(id)) || t("Other")).slice(0, 60);
    const sum = byName.get(name);
    byName.set(name, sum ? sum.map((m, i) => m + mins[i]) : mins);
  });
  const total = (m: number[]) => m.reduce((a, b) => a + b, 0);
  const run = streak(s.sessions, studyTasks(s.tasks, s.contexts), 1, true, s.blocks);
  return {
    v: 1,
    from: dates[0],
    days: days.map(Math.round),
    courses: [...byName]
      .sort((a, b) => total(b[1]) - total(a[1]))
      .slice(0, 30)
      .map(([name, m]) => ({ name, days: m.map(Math.round) })),
    streak: run.days,
    streakDay: dates[run.today ? DAYS - 1 : DAYS - 2],
  };
}

/** A new, unguessable id for the widget link (24 random bytes, safe in a web address). */
export function newWidgetId() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}
