import { useState } from "react";
import type { Course, Lesson, LessonStatus, Profile } from "./types";
import { todayISO } from "./dates";
import { dateLocale, t } from "@/lib/i18n";

export const LESSON_STATUSES: { id: LessonStatus; label: string; palette: string }[] = [
  { id: "todo", label: t("To do"), palette: "todo" },
  { id: "ongoing", label: t("Ongoing"), palette: "active" },
  { id: "done", label: t("Done"), palette: "ready" },
  { id: "reviewed", label: t("Reviewed"), palette: "mastered" },
];
export const NEXT_LESSON_STATUS: Record<LessonStatus, LessonStatus> = {
  todo: "done",
  ongoing: "done",
  done: "reviewed",
  reviewed: "todo",
};

export function tracksLessons(course: Course, profile: Profile | null) {
  return course.track_lessons ?? !!profile?.lessons_default;
}

export type CourseTab = "chapters" | "lessons";

/**
 * Which list a course card shows. A course you pinned opens on its pinned list; otherwise your
 * saved default (the switch above your courses) wins,
 * until you flip one card by hand; flipping the default again resets every card to it.
 */
export function useCourseTab(profile: Profile | null, course?: Course) {
  const base: CourseTab = course?.pin_tab ?? (profile?.course_tab === "lessons" ? "lessons" : "chapters");
  const [pick, setPick] = useState<{ tab: CourseTab; base: CourseTab } | null>(null);
  const tab = pick && pick.base === base ? pick.tab : base;
  return [tab, (t: CourseTab) => setPick({ tab: t, base })] as const;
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
  return (l.status === "todo" || l.status === "ongoing") && !!l.date && lessonISO(l.date, today) < today;
}

export function formatLessonDate(mmdd: string) {
  const [m, d] = mmdd.split("-").map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
}

/** "YYYY-MM-DD" to the stored "MM-DD". */
export const toMMDD = (iso: string) => iso.slice(5, 10);
