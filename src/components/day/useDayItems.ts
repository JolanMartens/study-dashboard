"use client";

import { useMemo } from "react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import type { PlanBlock, Task } from "@/lib/types";
import { isWeekBlock } from "@/components/planner/PlanGrid";
import { t } from "@/lib/i18n";

export type DayItem = { kind: "block"; block: PlanBlock; source: "planned" | "exam" } | { kind: "task"; task: Task };
export type DayGroup = { id: "overdue" | "planned" | "exam" | "due"; label: string; hint: string; items: DayItem[] };

/** How far back missed exam plan blocks still show up as overdue on Today. */
const OVERDUE_DAYS = 14;
/**
 * Overdue blocks seen today. Ticking one off keeps it on the list (crossed out) for the rest of
 * the day instead of making it vanish, like everything else on Today.
 */
const seenOverdue = { day: "", ids: new Set<string>() };
function overdueSeen(today: string) {
  if (seenOverdue.day !== today) {
    seenOverdue.day = today;
    seenOverdue.ids = new Set();
  }
  return seenOverdue.ids;
}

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
    let due: DayItem[] =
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
    // Today only: exam plan blocks from an earlier day you didn't tick off, and open tasks past their due date.
    let overdue: DayItem[] = [];
    if (date === today) {
      const seen = overdueSeen(today);
      const since = addDays(today, -OVERDUE_DAYS);
      const missed = blocks
        .filter((b) => !isWeekBlock(b) && b.date < today && b.date >= since)
        .filter((b) => !b.done || seen.has(b.id))
        .filter((b) => !b.task_id || !plannedTasks.has(b.task_id))
        .sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot || a.sort - b.sort);
      missed.forEach((b) => seen.add(b.id));
      // A task that's in a missed block shows as that block, not twice.
      const missedTasks = new Set(missed.map((b) => b.task_id).filter(Boolean));
      due = due.filter((i) => i.kind !== "task" || !missedTasks.has(i.task.id));
      const lateTasks = due.filter((i) => i.kind === "task" && i.task.status !== "done" && i.task.due_date! < today);
      overdue = [...missed.map((b): DayItem => ({ kind: "block", block: b, source: "exam" })), ...lateTasks];
      due = due.filter((i) => !lateTasks.includes(i));
    }
    const groups: DayGroup[] = [
      { id: "overdue", label: t("Overdue"), hint: t("Missed exam plan blocks and late tasks"), items: overdue },
      { id: "planned", label: t("Planned"), hint: t("From your week planner and added here"), items: planned },
      { id: "exam", label: t("Exam plan"), hint: t("From the study plan on the Exams page"), items: exam },
      { id: "due", label: t("Due soon"), hint: t("Tasks and to-dos with a due date"), items: due },
    ];
    return { groups, all: groups.flatMap((g) => g.items) };
  }, [blocks, tasks, date, ahead, today]);
}
