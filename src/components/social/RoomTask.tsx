"use client";

import { useState } from "react";
import { Check, ChevronDown, Target, X } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { studyTasks } from "@/lib/stats";
import { Icon } from "../Icon";
import { MenuItem, Popover } from "../ui";
import { isItemDone, useDayItems } from "../day/useDayItems";
import { blockLabel } from "../planner/PlanGrid";
import { useRoom, type RoomTask } from "./Room";

/**
 * "Working on": pick a chapter or task in a study room. Your room time counts for it; Complete saves the time
 * it took and ticks it off, and you pick the next one. The room's timer never stops for this.
 */
export function RoomTaskPicker() {
  const { task, setTask, completeTask } = useRoom();
  const { courses, chapters, lessons, tasks, contexts, activeTerm, coursesForTerm } = useData();
  const { all: today } = useDayItems(todayISO());
  const [q, setQ] = useState("");

  const courseName = (id: string | null | undefined) => courses.find((c) => c.id === id)?.name;
  const planned: RoomTask[] = today
    .filter((it) => !isItemDone(it) && (it.kind === "task" || it.block.kind !== "sport"))
    .map((it) => {
      if (it.kind === "task") {
        const c = courseName(it.task.course_id);
        return {
          kind: "task",
          itemId: it.task.id,
          courseId: it.task.course_id ?? null,
          label: c ? `${c} · ${it.task.title}` : it.task.title,
        };
      }
      const b = it.block;
      const course = courses.find((c) => c.id === b.course_id);
      const name = blockLabel(
        b,
        course,
        chapters.find((c) => c.id === b.chapter_id),
        lessons.find((l) => l.id === b.lesson_id),
      );
      return {
        kind: "block",
        itemId: b.id,
        courseId: b.kind === "custom" ? null : (b.course_id ?? null),
        chapterId: b.chapter_id ?? null,
        lessonId: b.lesson_id ?? null,
        label:
          (course && b.kind !== "custom" ? `${course.name} · ` : "") + (b.kind === "review" ? "Review: " : "") + name,
      };
    });
  const plannedIds = new Set(planned.map((p) => p.itemId));
  const openTasks: RoomTask[] = studyTasks(tasks, contexts)
    .filter((t) => t.status !== "done" && !plannedIds.has(t.id))
    .map((t) => {
      const c = courseName(t.course_id);
      return { kind: "task", itemId: t.id, courseId: t.course_id ?? null, label: c ? `${c} · ${t.title}` : t.title };
    });
  const termCourses = coursesForTerm(activeTerm);
  const openChapters: RoomTask[] = termCourses.flatMap((c) =>
    chapters
      .filter((ch) => ch.course_id === c.id && ch.status !== "mastered")
      .map((ch) => ({
        kind: "chapter" as const,
        itemId: ch.id,
        courseId: c.id,
        chapterId: ch.id,
        label: `${c.name} · ${ch.title}`,
      })),
  );

  const query = q.trim().toLowerCase();
  const groups = [
    { label: "Today's plan", items: planned },
    { label: "Tasks", items: openTasks },
    { label: "Chapters", items: openChapters },
  ]
    .map((g) => ({ ...g, items: g.items.filter((i) => !query || i.label.toLowerCase().includes(query)) }))
    .filter((g) => g.items.length);
  const iconOf = (t: RoomTask) => courses.find((c) => c.id === t.courseId)?.icon;

  return (
    <div className="mb-4 rounded-lg border border-line p-2.5">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted">
        <Target size={12} /> Working on
        <span className="font-normal">· only you see this; your time counts for it</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Popover
          width={360}
          trigger={({ toggle }) => (
            <button
              className="btn min-w-0 flex-1 justify-between py-1 text-sm"
              onClick={() => {
                setQ("");
                toggle();
              }}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {task && iconOf(task) && <Icon value={iconOf(task)!} size={13} />}
                <span className={`truncate ${task ? "" : "text-muted"}`}>
                  {task ? task.label : "Pick a chapter or task…"}
                </span>
              </span>
              <ChevronDown size={14} className="shrink-0 text-muted" />
            </button>
          )}
        >
          {(close) => (
            <div>
              <div className="sticky -top-1 z-10 -mx-1 -mt-1 bg-surface p-1">
                <input
                  autoFocus
                  className="input"
                  placeholder="Search…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {groups.length === 0 && (
                <p className="px-2 py-3 text-sm text-muted">
                  {query ? `Nothing matches “${q}”.` : "No open tasks or chapters. Add some first."}
                </p>
              )}
              {groups.map((g) => (
                <div key={g.label} className="mt-1">
                  <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                    {g.label}
                  </div>
                  {g.items.slice(0, 40).map((it) => (
                    <MenuItem
                      key={it.kind + it.itemId}
                      active={task?.itemId === it.itemId}
                      onClick={() => {
                        setTask(it);
                        close();
                      }}
                    >
                      {iconOf(it) ? <Icon value={iconOf(it)!} size={13} /> : <span className="w-[13px]" />}
                      <span className="min-w-0 flex-1 truncate">{it.label}</span>
                    </MenuItem>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Popover>
        {task && (
          <>
            <button
              className="btn btn-primary py-1 text-sm"
              onClick={completeTask}
              title="Save the time it took, tick it off and pick the next one. The room timer keeps going."
            >
              <Check size={14} /> Complete
            </button>
            <button
              className="icon-btn"
              onClick={() => setTask(null)}
              title="Stop working on this (time so far is saved)"
            >
              <X size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
