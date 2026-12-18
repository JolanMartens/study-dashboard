"use client";

import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { ChevronDown, GripVertical } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { formatLessonDate, isBehind, tracksLessons } from "@/lib/lessons";
import type { Course } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { Help } from "@/components/ui";
import { dateLocale, t } from "@/lib/i18n";

/** Drag ids for things that aren't blocks yet. */
export const LESSON_DRAG = "lesson:";
export const TASK_DRAG = "task:";
/** The "Add sport" card: drop it on a day and a window asks what you'll do. */
export const SPORT_DRAG = "sport:new";

const SHOWN = 5;

type Entry = { id: string; title: string; course?: Course; icon?: string; meta: string; late?: boolean };

/**
 * A side panel next to the week planner with what still needs a place: lessons you're behind on
 * and open tasks. Drag one onto a day to plan it.
 */
export function ToPlan() {
  const { lessons, tasks, courses, blocks, profile, contexts } = useData();
  const today = todayISO();
  const planned = new Set(
    blocks.filter((b) => b.date >= today && !b.done).flatMap((b) => [b.lesson_id, b.task_id].filter(Boolean)),
  );

  const behind: Entry[] = lessons
    .filter((l) => isBehind(l, today) && !planned.has(l.id))
    .map((l) => ({ l, course: courses.find((c) => c.id === l.course_id) }))
    .filter(({ course }) => course && tracksLessons(course, profile))
    .sort((a, b) => (a.l.date ?? "").localeCompare(b.l.date ?? ""))
    .map(({ l, course }) => ({
      id: LESSON_DRAG + l.id,
      title: l.title,
      course,
      meta: l.date ? formatLessonDate(l.date) : "",
      late: true,
    }));

  const open: Entry[] = tasks
    .filter((t) => t.status !== "done" && !planned.has(t.id))
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    .map((t) => ({
      id: TASK_DRAG + t.id,
      title: t.title,
      course: courses.find((c) => c.id === t.course_id),
      icon: contexts.find((c) => c.id === t.context_id && c.type === "sport")?.icon,
      meta: t.due_date ? dueLabel(t.due_date, today) : "",
      late: !!t.due_date && t.due_date < today,
    }));

  return (
    <aside className="flex flex-col gap-4">
      <div className="flex items-center gap-1 text-sm font-semibold">
        {t("To plan")}
        <Help more={t("Things you've already put on the planner from today on don't show up here.")}>
          {t("Drag a lesson or task onto a day to plan it.")}
        </Help>
      </div>
      <Section title={t("Lessons behind")} items={behind} empty={t("You're up to date with your lessons.")} />
      <Section title={t("Open tasks")} items={open} empty={t("No open tasks.")} />
      <div className="border-t border-line pt-3">
        <div className="mb-1 flex items-center gap-1 text-xs font-medium text-muted">
          {t("Quick add")}
          <Help>{t("Drag onto a day, then fill in what you'll do. Sport never counts toward your study stats.")}</Help>
        </div>
        <DragItem entry={{ id: SPORT_DRAG, title: t("Add sport"), icon: "tabler:run:green", meta: "drag" }} />
      </div>
    </aside>
  );
}

function Section({ title, items, empty }: { title: string; items: Entry[]; empty: string }) {
  const [all, setAll] = useState(false);
  const [folded, setFolded] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <div>
      <button
        onClick={() => setFolded((f) => !f)}
        className="mb-1 flex w-full items-center gap-1 text-xs font-medium text-muted hover:text-text"
        aria-expanded={!folded}
      >
        <ChevronDown size={12} className={`transition-transform ${folded ? "-rotate-90" : ""}`} />
        {title}
        <span className="ml-auto tabular-nums">{items.length}</span>
      </button>
      {!folded &&
        (items.length === 0 ? (
          <p className="px-1 text-xs text-muted">{empty}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {shown.map((e) => (
              <DragItem key={e.id} entry={e} />
            ))}
            {items.length > SHOWN && (
              <button className="px-1 text-left text-xs text-muted hover:text-text" onClick={() => setAll((a) => !a)}>
                {all ? t("Show less") : t("Show {v} more", { v: items.length - SHOWN })}
              </button>
            )}
          </div>
        ))}
    </div>
  );
}

function DragItem({ entry }: { entry: Entry }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: entry.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`touch-manipulation select-none ${isDragging ? "opacity-40" : ""}`}
      title={entry.course ? `${entry.title} · ${entry.course.name}` : entry.title}
    >
      <ToPlanCard entry={entry} />
    </div>
  );
}

/** One row in the panel, also drawn under the cursor while dragging. */
export function ToPlanCard({ entry, lifted }: { entry: Entry; lifted?: boolean }) {
  return (
    <div
      className={`flex cursor-grab items-center gap-1.5 rounded-md border bg-surface px-1.5 py-1 text-xs ${
        entry.id === SPORT_DRAG
          ? "border-dashed border-[var(--tag-green-fg)] bg-[var(--tag-green-bg)]! font-medium text-[var(--tag-green-fg)]"
          : "border-line"
      } ${lifted ? "cursor-grabbing shadow-lg" : "hover:border-accent"}`}
    >
      <GripVertical size={11} className="shrink-0 text-muted/60" />
      {entry.icon ? (
        <Icon value={entry.icon} size={12} />
      ) : (
        entry.course && <Icon value={entry.course.icon} size={12} />
      )}
      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
      {entry.meta && (
        <span className={`shrink-0 tabular-nums ${entry.late ? "text-[var(--st-todo-fg)]" : "text-muted"}`}>
          {entry.meta}
        </span>
      )}
    </div>
  );
}

/** The entry for a drag id, for the card that follows the cursor. */
export function useToPlanEntry(id: string | null): Entry | null {
  const { lessons, tasks, courses } = useData();
  if (!id) return null;
  if (id === SPORT_DRAG) return { id, title: t("Add sport"), icon: "tabler:run:green", meta: "" };
  if (id.startsWith(LESSON_DRAG)) {
    const l = lessons.find((x) => x.id === id.slice(LESSON_DRAG.length));
    return l ? { id, title: l.title, course: courses.find((c) => c.id === l.course_id), meta: "", late: false } : null;
  }
  if (id.startsWith(TASK_DRAG)) {
    const t = tasks.find((x) => x.id === id.slice(TASK_DRAG.length));
    return t ? { id, title: t.title, course: courses.find((c) => c.id === t.course_id), meta: "" } : null;
  }
  return null;
}

function dueLabel(due: string, today: string) {
  if (due < today) return t("Overdue");
  if (due === today) return t("Today");
  return new Date(due + "T12:00").toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
}
