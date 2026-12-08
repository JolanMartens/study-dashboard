"use client";

import { useMemo } from "react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import type { PlanBlock, Task } from "@/lib/types";
import { isWeekBlock } from "@/components/planner/PlanGrid";

export type DayItem = { kind: "block"; block: PlanBlock; source: "planned" | "exam" } | { kind: "task"; task: Task };
export type DayGroup = { id: "planned" | "exam" | "due"; label: string; hint: string; items: DayItem[] };

export const isItemDone = (i: DayItem) => (i.kind === "block" ? i.block.done : i.task.status === "done");

/**
 * Everything on My Day for one date: week planner blocks, exam plan blocks and tasks that are
 * due soon. Shared by the My Day page and the Today's plan widget so they always agree.
 */
export function useDayItems(date: string) {
  const { blocks, tasks, profile } = useData();
  const ahead = profile?.day_tasks ?? 1;
  const today = todayISO();
  return useMemo(() => {
    const onDay = blocks.filter((b) => b.date === date).sort((a, b) => a.slot - b.slot || a.sort - b.sort);
    const planned: DayItem[] = onDay.filter(isWeekBlock).map((b) => ({ kind: "block", block: b, source: "planned" }));
    const exam: DayItem[] = onDay
      .filter((b) => !isWeekBlock(b))
      .map((b) => ({ kind: "block", block: b, source: "exam" }));
    // A task you planned on this day shows as its block, not twice.
    const plannedTasks = new Set(onDay.map((b) => b.task_id).filter(Boolean));
    const due: DayItem[] =
      ahead < 0
        ? []
        : tasks
            .filter((t) => !plannedTasks.has(t.id))
            .filter((t) => t.due_date && t.due_date <= addDays(date, ahead))
            // Done tasks stay on the day they were finished, open ones until they're done.
            .filter((t) =>
              t.status === "done"
                ? !!t.completed_at && todayISO(new Date(t.completed_at)) === date
                : date === today || t.due_date! >= date,
            )
            .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
            .map((t) => ({ kind: "task", task: t }));
    const groups: DayGroup[] = [
      { id: "planned", label: "Planned", hint: "From your week planner and added here", items: planned },
      { id: "exam", label: "Exam plan", hint: "From the study plan on the Exams page", items: exam },
      { id: "due", label: "Due soon", hint: "Tasks and to-dos with a due date", items: due },
    ];
    return { groups, all: groups.flatMap((g) => g.items) };
  }, [blocks, tasks, date, ahead, today]);
}
