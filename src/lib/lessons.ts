import type { Course, Lesson, LessonStatus, Profile } from "./types";
import { todayISO } from "./dates";

export const LESSON_STATUSES: { id: LessonStatus; label: string; palette: string }[] = [
  { id: "todo", label: "To do", palette: "todo" },
  { id: "done", label: "Done", palette: "ready" },
  { id: "reviewed", label: "Reviewed", palette: "mastered" },
];
export const NEXT_LESSON_STATUS: Record<LessonStatus, LessonStatus> = {
  todo: "done",
  done: "reviewed",
  reviewed: "todo",
};

export function tracksLessons(course: Course, profile: Profile | null) {
  return course.track_lessons ?? !!profile?.lessons_default;
}

/**
 * A lesson date has no year. It belongs to the school year you're in now,
 * which runs from August to July: "03-12" in December 2026 means 12 March 2027.
 */
export function lessonISO(mmdd: string, today = todayISO()) {
  const [y, m] = today.split("-").map(Number);
  const start = m >= 8 ? y : y - 1;
  const month = Number(mmdd.slice(0, 2));
  return `${month >= 8 ? start : start + 1}-${mmdd}`;
}

export function isBehind(l: Lesson, today = todayISO()) {
  return l.status === "todo" && !!l.date && lessonISO(l.date, today) < today;
}

export function formatLessonDate(mmdd: string) {
  const [m, d] = mmdd.split("-").map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "YYYY-MM-DD" to the stored "MM-DD". */
export const toMMDD = (iso: string) => iso.slice(5, 10);
