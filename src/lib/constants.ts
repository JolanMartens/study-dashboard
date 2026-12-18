import type { ChapterStatus, ContextType, Period, Priority, NamedColor, TagColor, TaskStatus } from "./types";
import { t } from "@/lib/i18n";

export const TASK_STATUSES: { id: TaskStatus; label: string; color: TagColor }[] = [
  { id: "todo", label: t("To-do"), color: "gray" },
  { id: "active", label: t("Active"), color: "blue" },
  { id: "done", label: t("Done"), color: "green" },
];

export const PRIORITIES: { id: Priority; label: string; color: TagColor; dot: string }[] = [
  { id: "urgent", label: t("Urgent"), color: "red", dot: "🔴" },
  { id: "high", label: t("High"), color: "yellow", dot: "🟡" },
  { id: "normal", label: t("Normal"), color: "green", dot: "🟢" },
  { id: "low", label: t("Low"), color: "gray", dot: "⚪" },
];
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export const CHAPTER_STATUSES: { id: ChapterStatus; label: string }[] = [
  { id: "todo", label: t("To-do") },
  { id: "active", label: t("Active") },
  { id: "ready", label: t("Ready") },
  { id: "mastered", label: t("Mastered") },
];
export const NEXT_CHAPTER_STATUS: Record<ChapterStatus, ChapterStatus> = {
  todo: "active",
  active: "ready",
  ready: "mastered",
  mastered: "todo",
};

export const CONTEXT_TYPES: { id: ContextType; label: string }[] = [
  { id: "academic", label: t("Academic") },
  { id: "personal", label: t("Personal") },
  { id: "project", label: t("Project") },
  { id: "sport", label: t("Sport / exercise") },
];

export const PERIODS: { id: Period; label: string; short: string }[] = [
  { id: "s1", label: t("Semester 1"), short: "S1" },
  { id: "s2", label: t("Semester 2"), short: "S2" },
  { id: "year", label: t("Whole year"), short: t("Year") },
];

export const TAG_COLORS: NamedColor[] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

export const isCustomColor = (c: string | null | undefined): c is `#${string}` => !!c && c.startsWith("#");

/**
 * Soft background and text color for a tag color. Named colors come from the theme;
 * your own colors are mixed with the theme's card and text colors so they stay readable in dark themes too.
 */
export function tagBg(c: TagColor | null | undefined) {
  if (isCustomColor(c)) return `color-mix(in srgb, ${c} 20%, var(--surface))`;
  return `var(--tag-${c || "gray"}-bg)`;
}
export function tagFg(c: TagColor | null | undefined) {
  if (isCustomColor(c)) return `color-mix(in srgb, ${c} 78%, var(--text))`;
  return `var(--tag-${c || "gray"}-fg)`;
}

export function tagStyle(color: TagColor) {
  return { background: tagBg(color), color: tagFg(color) };
}
export function chapterStyle(status: ChapterStatus) {
  return { background: `var(--st-${status}-bg)`, color: `var(--st-${status}-fg)` };
}
