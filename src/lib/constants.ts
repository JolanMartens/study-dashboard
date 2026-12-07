import type { ChapterStatus, ContextType, Period, Priority, TagColor, TaskStatus } from "./types";

export const TASK_STATUSES: { id: TaskStatus; label: string; color: TagColor }[] = [
  { id: "todo", label: "To-do", color: "gray" },
  { id: "active", label: "Active", color: "blue" },
  { id: "done", label: "Done", color: "green" },
];

export const PRIORITIES: { id: Priority; label: string; color: TagColor; dot: string }[] = [
  { id: "urgent", label: "Urgent", color: "red", dot: "🔴" },
  { id: "high", label: "High", color: "yellow", dot: "🟡" },
  { id: "normal", label: "Normal", color: "green", dot: "🟢" },
  { id: "low", label: "Low", color: "gray", dot: "⚪" },
];
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export const CHAPTER_STATUSES: { id: ChapterStatus; label: string }[] = [
  { id: "todo", label: "To-do" },
  { id: "active", label: "Active" },
  { id: "ready", label: "Ready" },
  { id: "mastered", label: "Mastered" },
];
export const NEXT_CHAPTER_STATUS: Record<ChapterStatus, ChapterStatus> = {
  todo: "active",
  active: "ready",
  ready: "mastered",
  mastered: "todo",
};

export const CONTEXT_TYPES: { id: ContextType; label: string }[] = [
  { id: "academic", label: "Academic" },
  { id: "personal", label: "Personal" },
  { id: "project", label: "Project" },
];

export const PERIODS: { id: Period; label: string; short: string }[] = [
  { id: "s1", label: "Semester 1", short: "S1" },
  { id: "s2", label: "Semester 2", short: "S2" },
  { id: "year", label: "Whole year", short: "Year" },
];

export const TAG_COLORS: TagColor[] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

export const EMOJI_CHOICES = [
  "📘",
  "📗",
  "📕",
  "📙",
  "📓",
  "🧮",
  "💻",
  "🖥️",
  "🌐",
  "📡",
  "🔌",
  "⚡",
  "🔥",
  "💧",
  "🧪",
  "🔬",
  "📐",
  "📊",
  "📈",
  "💶",
  "🏗️",
  "⚙️",
  "🤖",
  "🧠",
  "🎓",
  "📝",
  "🗂️",
  "🧾",
  "🏠",
  "🧹",
  "🛒",
  "🎁",
  "📷",
  "🏃",
  "🎵",
  "✈️",
  "❤️",
  "⭐",
  "📌",
  "🚀",
];

export function tagStyle(color: TagColor) {
  return { background: `var(--tag-${color}-bg)`, color: `var(--tag-${color}-fg)` };
}
export function chapterStyle(status: ChapterStatus) {
  return { background: `var(--st-${status}-bg)`, color: `var(--st-${status}-fg)` };
}
