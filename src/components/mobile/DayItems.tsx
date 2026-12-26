"use client";

/** What you do on a day, on phones: the rows of the checklist and the plan of one day. */
import { useState } from "react";
import { MapPin } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { addDays, slotsFor } from "@/lib/plan";
import { formatEst } from "@/lib/stats";
import { hhmm, type TimetableEvent } from "@/lib/timetable";
import type { Exam, PlanBlock } from "@/lib/types";
import { tagBg, tagFg } from "@/lib/constants";
import type { DayItem } from "../day/useDayItems";
import { PlayButton } from "../focus/PlayButton";
import { Icon } from "../Icon";
import {
  AddBlock,
  BlockModal,
  ExamIcon,
  blockLabel,
  celebrate,
  examColors,
  isWeekBlock,
  timerLabel,
  usePlanKind,
} from "../planner/PlanGrid";
import { DEFAULT_SPORT_ICON, sportColor, useShowEst } from "../planner/SportDialog";
import { Tick } from "./kit";
import { TaskRow } from "./TaskSheet";
import { dateLocale, t } from "@/lib/i18n";

/** One planned block: tick, name, and one quiet line under it. Tap it for its notes, day and time. */
export function BlockRow({ block: b, note }: { block: PlanBlock; note?: string }) {
  const { courses, chapters, lessons, profile, toggleBlockDone } = useData();
  const showEst = useShowEst();
  const [open, setOpen] = useState(false);
  const course = courses.find((c) => c.id === b.course_id);
  const chapter = chapters.find((c) => c.id === b.chapter_id);
  const lesson = lessons.find((l) => l.id === b.lesson_id);
  const sport = b.kind === "sport";
  const label = blockLabel(b, course, chapter, lesson);
  const today = todayISO();
  const late = !b.done && b.date < today;
  const meta = [
    b.kind === "review" && t("Review"),
    course && label !== course.name && course.name,
    showEst && b.est ? formatEst(b.est) : null,
    note,
  ].filter(Boolean);
  const color = sport ? sportColor(b.icon) : (course?.color ?? "gray");
  return (
    <div className="flex items-center gap-2 px-3.5 py-2.5">
      <Tick done={b.done} onClick={(el) => celebrate(toggleBlockDone(b), el)} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(true)}>
        <span className={`block truncate font-medium ${b.done ? "text-muted line-through" : ""}`}>{label}</span>
        {(meta.length > 0 || late) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted">
            {(sport || course) && (
              <Icon value={sport ? b.icon || DEFAULT_SPORT_ICON : course!.icon} size={12} color={tagFg(color)} />
            )}
            <span className="truncate">{meta.join(" · ")}</span>
            {late && (
              <span className="shrink-0 font-semibold text-[var(--st-todo-fg)]">
                {b.date === addDays(today, -1)
                  ? t("Yesterday")
                  : new Date(b.date + "T12:00").toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
              </span>
            )}
          </span>
        )}
      </button>
      {!sport && !b.done && b.date <= today && (
        <PlayButton
          link={{
            itemId: b.id,
            courseId: b.kind === "custom" ? null : (b.course_id ?? null),
            chapterId: b.chapter_id ?? null,
            lessonId: b.lesson_id ?? null,
            label: timerLabel(b, course, chapter, lesson),
          }}
        />
      )}
      {open && (
        <BlockModal
          block={b}
          slots={slotsFor(profile, isWeekBlock(b) ? "week" : "exam")}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function ItemRow({ item, onTask }: { item: DayItem; onTask: (id: string) => void }) {
  return item.kind === "task" ? (
    <TaskRow task={item.task} onOpen={() => onTask(item.task.id)} />
  ) : (
    <BlockRow block={item.block} />
  );
}

/** An exam on this day, in the exam color. */
export function ExamBanner({ exam: e }: { exam: Exam }) {
  const { courses, profile } = useData();
  const ex = examColors(profile?.plan_exam_color);
  return (
    <div
      className="mb-3 flex items-center gap-3 rounded-[20px] px-4 py-3"
      style={{ background: ex.solid, color: ex.on }}
    >
      <ExamIcon courseId={e.course_id} size={22} color={ex.on} />
      <div className="min-w-0 flex-1">
        <div className="app-title truncate text-base font-semibold">
          {e.title || courses.find((c) => c.id === e.course_id)?.name || t("Exam")}
        </div>
        <div className="truncate text-sm opacity-85">{[t("Exam"), e.time, e.location].filter(Boolean).join(" · ")}</div>
      </div>
    </div>
  );
}

/** A class: its hours on the left, a card in the color of the course on the right. */
export function ClassRow({ event: e, now, onOpen }: { event: TimetableEvent; now: Date; onOpen?: () => void }) {
  const past = e.end < now;
  const live = e.start <= now && !past;
  const Tag = onOpen ? "button" : "div";
  return (
    <div className={`flex gap-3 ${past ? "opacity-50" : ""}`}>
      <div className="w-11 shrink-0 pt-2.5 text-right text-xs leading-tight tabular-nums">
        {!e.allDay && (
          <>
            <div className="font-semibold">{hhmm(e.start)}</div>
            <div className="text-muted">{hhmm(e.end)}</div>
          </>
        )}
      </div>
      <Tag
        onClick={onOpen}
        className="min-w-0 flex-1 rounded-2xl px-3.5 py-2.5 text-left"
        style={{
          background: tagBg(e.color),
          color: tagFg(e.color),
          boxShadow: live ? `inset 0 0 0 2px ${tagFg(e.color)}` : undefined,
        }}
      >
        <div className="flex items-center gap-1.5 font-semibold">
          {e.course && <Icon value={e.course.icon} size={15} />}
          <span className="min-w-0 flex-1 truncate">{e.title}</span>
          {live && <span className="shrink-0 text-xs font-bold">{t("Now")}</span>}
        </div>
        {(e.location || e.allDay) && (
          <div className="mt-0.5 flex items-center gap-1 text-xs opacity-85">
            {e.allDay ? t("All day") : <MapPin size={11} />}
            <span className="truncate">{e.location}</span>
          </div>
        )}
      </Tag>
    </div>
  );
}

/** The parts of one day (morning, afternoon…) with what's planned, and a + for each. */
export function DaySlots({ date }: { date: string }) {
  const { blocks, profile } = useData();
  const kind = usePlanKind();
  const slots = slotsFor(profile, kind);
  const here = blocks.filter((b) => b.date === date).sort((a, b) => a.sort - b.sort);
  const own = here.filter((b) => isWeekBlock(b) === (kind === "week"));
  const fromExam = kind === "week" ? here.filter((b) => !isWeekBlock(b)) : [];
  return (
    <>
      {slots.map((name, s) => {
        const list = own.filter((b) => Math.min(b.slot, slots.length - 1) === s);
        return (
          <section key={s} className="card mb-3 overflow-hidden">
            <div className="flex items-center justify-between py-1.5 pr-2 pl-4 [&_.btn]:border-transparent [&_.btn]:bg-transparent [&_.btn]:font-semibold [&_.btn]:text-accent">
              <h3 className={`text-sm font-semibold ${list.length ? "" : "text-muted"}`}>
                {slots.length > 1 ? name : t("Planned")}
              </h3>
              <AddBlock date={date} slot={s} labeled />
            </div>
            {list.length > 0 && (
              <div className="divide-y divide-line border-t border-line">
                {list.map((b) => (
                  <BlockRow key={b.id} block={b} />
                ))}
              </div>
            )}
          </section>
        );
      })}
      {fromExam.length > 0 && (
        <section className="card mb-3 overflow-hidden">
          <h3 className="px-4 py-3 text-sm font-semibold">{t("Exam plan")}</h3>
          <div className="divide-y divide-line border-t border-line">
            {fromExam.map((b) => (
              <BlockRow key={b.id} block={b} note={slotsFor(profile, "exam")[b.slot]} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
