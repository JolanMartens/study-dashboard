import type { Chapter, Exam, Lesson, PlanBlock, Profile } from "./types";
import { todayISO } from "./dates";
import { t } from "@/lib/i18n";

export const DEFAULT_SLOTS = [t("Morning"), t("Afternoon"), t("Evening")];
export const SLOT_PRESETS: { label: string; slots: string[] }[] = [
  { label: t("One block per day"), slots: [t("Day")] },
  { label: t("Morning and afternoon"), slots: [t("Morning"), t("Afternoon")] },
  { label: t("Morning, afternoon and evening"), slots: [t("Morning"), t("Afternoon"), t("Evening")] },
];

/** The parts of the day for the exam planner, or for the week planner on My Day (falls back to the exam ones). */
export function slotsFor(profile: Profile | null, kind: "exam" | "week" = "exam"): string[] {
  // Saved names are shown in your language when they're the standard ones ("Morning" becomes "Ochtend").
  if (kind === "week" && profile?.week_slots?.length) return profile.week_slots.map((s) => t(s));
  return profile?.plan_slots?.length ? profile.plan_slots.map((s) => t(s)) : DEFAULT_SLOTS;
}

export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00");
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

export function isWeekend(iso: string) {
  const d = new Date(iso + "T12:00").getDay();
  return d === 0 || d === 6;
}

/** The days shown in the planner: from the start day up to the last exam (at most 150 days). */
export function planDays(from: string, exams: Exam[]) {
  const last = exams.reduce((m, e) => (e.date > m ? e.date : m), addDays(from, 13));
  const days: string[] = [];
  for (let d = from; d <= last && days.length < 150; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Weekdays off (0 = Sunday … 6 = Saturday). Older settings had a single "plan on weekends" switch. */
export function restWeekdays(p: Pick<Profile, "plan_rest_days" | "plan_weekends"> | null) {
  if (p?.plan_rest_days) return p.plan_rest_days;
  return p?.plan_weekends === false ? [0, 6] : [];
}

export function isRestDay(
  date: string,
  p: Pick<Profile, "plan_rest_days" | "plan_weekends" | "plan_rest_dates"> | null,
) {
  return restWeekdays(p).includes(new Date(date + "T12:00").getDay()) || !!p?.plan_rest_dates?.includes(date);
}

type NewBlock = Omit<PlanBlock, "id" | "sort">;

export type PlanWhat = "chapters" | "lessons" | "both";

/**
 * What there is to plan for a course: its chapters, or its lessons, depending on the
 * "What can I plan?" setting. With "both", a course without chapters uses its lessons.
 * `need` is study (not known yet), review (known, worth repeating) or null (nothing to do).
 */
export function studyItems(courseId: string, what: PlanWhat, chapters: Chapter[], lessons: Lesson[]) {
  const chs = chapters.filter((c) => c.course_id === courseId);
  const useLessons = what === "lessons" || (what === "both" && chs.length === 0);
  if (useLessons)
    return lessons
      .filter((l) => l.course_id === courseId)
      .map((l) => ({
        chapter_id: null,
        lesson_id: l.id,
        need:
          l.status === "todo" || l.status === "ongoing"
            ? ("study" as const)
            : l.status === "done"
              ? ("review" as const)
              : null,
      }));
  return chs.map((c) => ({
    chapter_id: c.id,
    lesson_id: null,
    need:
      c.status === "todo" || c.status === "active"
        ? ("study" as const)
        : c.status === "ready"
          ? ("review" as const)
          : null,
  }));
}

/**
 * Suggests a plan: for each exam, the chapters that still need work are spread over the
 * free parts of the days since the previous exam. Ready chapters get a review block,
 * mastered ones are skipped, and the last day before the exam is for reviewing the whole course.
 * Only empty spots are filled, so anything you planned yourself stays.
 */
export function autoFill({
  exams,
  chapters,
  lessons = [],
  what = "chapters",
  blocks,
  days,
  slots,
  reviewDay = true,
}: {
  exams: Exam[];
  chapters: Chapter[];
  lessons?: Lesson[];
  what?: PlanWhat;
  blocks: PlanBlock[];
  days: string[];
  slots: number;
  /** Keep the last day before each exam for reviewing the whole course. */
  reviewDay?: boolean;
}): { add: NewBlock[]; notPlaced: { exam: Exam; count: number }[] } {
  const taken = new Set(blocks.map((b) => `${b.date}|${Math.min(b.slot, slots - 1)}`));
  const add: NewBlock[] = [];
  const notPlaced: { exam: Exam; count: number }[] = [];
  const upcoming = exams
    .filter((e) => e.course_id && e.date > (days[0] ?? ""))
    .sort((a, b) => a.date.localeCompare(b.date));

  let windowStart = days[0];
  for (const exam of upcoming) {
    // Study for this exam after the previous one; if they're too close together, use the whole period before it.
    let windowDays = days.filter((d) => d >= windowStart && d < exam.date);
    if (windowDays.length < 2) windowDays = days.filter((d) => d < exam.date);
    windowStart = addDays(exam.date, 1);
    if (!windowDays.length) continue;

    const free = (d: string) => Array.from({ length: slots }, (_, s) => s).filter((s) => !taken.has(`${d}|${s}`));
    const take = (d: string, s: number, b: Omit<NewBlock, "date" | "slot">) => {
      taken.add(`${d}|${s}`);
      add.push({ ...b, date: d, slot: s });
    };

    // The last day before the exam: review the whole course.
    const useReview = reviewDay && windowDays.length >= 2;
    const studyDays = useReview ? windowDays.slice(0, -1) : windowDays;
    if (useReview) {
      const last = windowDays[windowDays.length - 1];
      const alreadyReviewing = blocks.some((b) => b.date === last && b.course_id === exam.course_id);
      if (!alreadyReviewing)
        for (const s of free(last))
          take(last, s, { course_id: exam.course_id, chapter_id: null, kind: "review", done: false });
    }

    const planned = new Set(blocks.flatMap((b) => [b.chapter_id, b.lesson_id]).filter(Boolean));
    const todo = studyItems(exam.course_id!, what, chapters, lessons)
      .filter((it) => it.need && !planned.has(it.chapter_id ?? it.lesson_id))
      .map((it) => ({ ...it, kind: it.need! }));
    // Study first, reviews of chapters you already know after.
    todo.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "study" ? -1 : 1));

    const cells = studyDays.flatMap((d) => free(d).map((s) => [d, s] as const));
    if (!todo.length) continue;
    const fit = Math.min(todo.length, cells.length);
    for (let i = 0; i < fit; i++) {
      const [d, s] = cells[Math.floor((i * cells.length) / fit)];
      take(d, s, {
        course_id: exam.course_id,
        chapter_id: todo[i].chapter_id,
        lesson_id: todo[i].lesson_id,
        kind: todo[i].kind,
        done: false,
      });
    }
    if (todo.length > fit) notPlaced.push({ exam, count: todo.length - fit });
  }
  return { add, notPlaced };
}
