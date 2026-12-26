"use client";

/** Plan > Planner on phones: one day at a time with its classes, exams, plan and tasks together. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import { addDaysDate, useTimetable } from "@/lib/timetable";
import { tagFg } from "@/lib/constants";
import { sportColor } from "../planner/SportDialog";
import { PlanKindProvider, examColors, mondayOf } from "../planner/PlanGrid";
import { useRollover } from "../day/useRollover";
import { AppHeader, RowCard, SectionTitle, SegmentLinks, useNow } from "./kit";
import { ClassRow, DaySlots, ExamBanner } from "./DayItems";
import { TaskRow, useTaskSheet } from "./TaskSheet";
import { WeekStrip } from "./WeekStrip";
import { planPages } from "./planPages";
import { t } from "@/lib/i18n";

/** Plan's title and the switch between its pages. The page's own buttons go in as children. */
export function PlanHeader({ page, children }: { page: string; children?: React.ReactNode }) {
  const { profile } = useData();
  return (
    <>
      <AppHeader title={t("Plan")}>{children}</AppHeader>
      <SegmentLinks options={planPages(profile)} value={page} />
    </>
  );
}

export function MobilePlanner({ actions }: { actions: React.ReactNode }) {
  const { blocks, exams, tasks, courses, profile } = useData();
  const [date, setDate] = useState(todayISO);
  const now = useNow();
  const monday = mondayOf(date);
  const from = useMemo(() => parseISO(monday), [monday]);
  const to = useMemo(() => addDaysDate(from, 7), [from]);
  const { events } = useTimetable(from, to);
  const { open, sheet } = useTaskSheet();
  useRollover();

  const day = parseISO(date);
  const next = parseISO(addDays(date, 1));
  const classes = events.filter((e) => e.start < next && e.end > day);
  const planned = new Set(blocks.filter((b) => b.date === date).map((b) => b.task_id));
  const due = tasks.filter((x) => x.due_date === date && !planned.has(x.id));
  const examColor = examColors(profile?.plan_exam_color).solid;

  const dots = (d: string) => [
    ...exams.filter((e) => e.date === d).map(() => examColor),
    ...blocks
      .filter((b) => b.date === d)
      .map((b) => tagFg(b.kind === "sport" ? sportColor(b.icon) : courses.find((c) => c.id === b.course_id)?.color)),
    ...tasks.filter((x) => x.due_date === d && x.status !== "done").map(() => "var(--muted)"),
  ];

  return (
    <div>
      <PlanHeader page="/day">{actions}</PlanHeader>
      <WeekStrip date={date} onChange={setDate} dots={dots} />
      {exams
        .filter((e) => e.date === date)
        .map((e) => (
          <ExamBanner key={e.id} exam={e} />
        ))}
      {classes.length > 0 && (
        <Link href="/timetable" className="mb-4 flex flex-col gap-2">
          {classes.map((e) => (
            <ClassRow key={e.id} event={e} now={now} />
          ))}
        </Link>
      )}
      <PlanKindProvider value="week">
        <div data-tour="day-list">
          <DaySlots date={date} />
        </div>
      </PlanKindProvider>
      {due.length > 0 && (
        <>
          <SectionTitle>{t("Due this day")}</SectionTitle>
          <RowCard>
            {due.map((x) => (
              <TaskRow key={x.id} task={x} onOpen={() => open(x.id)} />
            ))}
          </RowCard>
        </>
      )}
      {sheet}
    </div>
  );
}
