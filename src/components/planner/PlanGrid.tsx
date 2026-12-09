"use client";

import { createContext, useContext, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, isRestDay, restWeekdays } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import { isCustomColor, tagBg, tagFg } from "@/lib/constants";
import type { Chapter, Course, Lesson, PlanBlock, TagColor } from "@/lib/types";
import { LessonStatusLabel } from "@/components/courses/Lessons";
import { formatLessonDate } from "@/lib/lessons";
import { Modal, Popover } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ChapterStatusLabel } from "@/components/courses/CourseCard";
import { useIsPhone } from "@/lib/useIsPhone";
import { formatEst } from "@/lib/stats";
import { DEFAULT_SPORT_ICON, EstBadge, EstPicker, SPORT_COLOR, SportDialog } from "./SportDialog";

/**
 * The planner grid, shared by the exam planner and the week planner (My Day).
 * Both store blocks in the same table: week planner blocks have plan "week".
 */
export type PlanKind = "exam" | "week";
const KindCtx = createContext<PlanKind>("exam");
export const PlanKindProvider = KindCtx.Provider;
export const usePlanKind = () => useContext(KindCtx);

export const isWeekBlock = (b: PlanBlock) => b.plan === "week";

/** The blocks of the planner you're in. */
export function usePlanBlocks() {
  const { blocks } = useData();
  const kind = usePlanKind();
  return blocks.filter((b) => (kind === "week" ? isWeekBlock(b) : !isWeekBlock(b)));
}

export const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The exam's course icon, drawn in one color so it reads on the exam label. */
export function ExamIcon({ courseId, size, color }: { courseId: string | null; size: number; color: string }) {
  const { courses } = useData();
  const c = courses.find((x) => x.id === courseId);
  return (
    <span className="inline-flex shrink-0 items-center justify-center" style={{ width: size + 2, height: size + 2 }}>
      {c ? <Icon value={c.icon} size={size} color={color} /> : <CalendarClock size={size} style={{ color }} />}
    </span>
  );
}

/** Colors for exam days: the theme accent unless you picked one in Plan settings. */
export function examColors(c: TagColor | null | undefined) {
  const solid = !c ? "var(--accent)" : isCustomColor(c) ? c : tagFg(c);
  return {
    solid,
    on: c ? "#fff" : "var(--accent-fg)",
    soft: `color-mix(in srgb, ${solid} 14%, var(--surface))`,
    text: `color-mix(in srgb, ${solid} 75%, var(--text))`,
  };
}

export function mondayOf(iso: string) {
  const dow = (new Date(iso + "T12:00").getDay() + 6) % 7;
  return addDays(iso, -dow);
}

/** One row per week, Monday first. */
export function CalendarGrid({
  days,
  from,
  slots,
  onOpen,
}: {
  days: string[];
  from: string;
  slots: string[];
  onOpen: (d: string) => void;
}) {
  const { exams } = useData();
  const blocks = usePlanBlocks();
  const last = days[days.length - 1];
  const weeks: string[][] = [];
  for (let m = mondayOf(from); m <= last; m = addDays(m, 7))
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  const shown = new Set(days);
  const { profile } = useData();
  // Weekends stay in the plan; hiding them only hides the columns (exams on a weekend still show).
  const hideWeekends =
    !!profile?.plan_hide_weekends &&
    !weeks.flat().some((d) => {
      const wd = new Date(d + "T12:00").getDay();
      return (wd === 0 || wd === 6) && (exams.some((e) => e.date === d) || blocks.some((b) => b.date === d));
    });
  const cols = hideWeekends ? 5 : 7;
  const isPhone = useIsPhone();
  if (isPhone) {
    // Phones get a list, one day under the other, instead of a grid that's too wide to read
    const list = days.filter((d) => {
      const wd = new Date(d + "T12:00").getDay();
      return !hideWeekends || (wd !== 0 && wd !== 6);
    });
    return (
      <div className="card overflow-hidden print:border-0">
        {list.map((d) => (
          <DayCell key={d} date={d} slots={slots} active firstOfRow phone onOpen={() => onOpen(d)} />
        ))}
      </div>
    );
  }
  return (
    <div className="card overflow-x-auto print:overflow-visible print:border-0">
      <div className="grid min-w-[760px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {WEEK.slice(0, cols).map((d) => (
          <div
            key={d}
            className="border-b border-line px-2 py-1.5 text-xs font-medium text-muted [&:not(:first-child)]:border-l"
          >
            {d}
          </div>
        ))}
        {weeks
          .flatMap((w) => w.slice(0, cols))
          .map((d, i) => (
            <DayCell
              key={d}
              date={d}
              slots={slots}
              active={shown.has(d)}
              firstOfRow={i % cols === 0}
              onOpen={() => onOpen(d)}
            />
          ))}
      </div>
    </div>
  );
}

export function DayCell({
  date,
  slots,
  active,
  firstOfRow,
  phone = false,
  onOpen,
}: {
  date: string;
  slots: string[];
  active: boolean;
  firstOfRow: boolean;
  /** One row in the phone list: shows the weekday and no fixed height */
  phone?: boolean;
  onOpen: () => void;
}) {
  const { exams, courses, profile } = useData();
  const today = date === todayISO();
  const dayExams = exams.filter((e) => e.date === date);
  const rest = isRestDay(date, profile) && !dayExams.length;
  const d = new Date(date + "T12:00");
  const showMonth = d.getDate() === 1 || firstOfRow;
  const examDay = dayExams.length > 0;
  const ex = examColors(profile?.plan_exam_color);
  return (
    <div
      className={`relative flex ${phone ? "min-h-0 last:border-b-0" : "min-h-32"} flex-col border-b border-line break-inside-avoid ${firstOfRow ? "" : "border-l"} ${
        !active ? "bg-hover/40" : ""
      } ${today && !examDay ? "bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]" : ""}`}
      style={
        examDay && (profile?.plan_exam_fill !== false || profile?.plan_exam_border !== false)
          ? {
              background: profile?.plan_exam_fill !== false ? ex.soft : undefined,
              boxShadow: profile?.plan_exam_border !== false ? `inset 0 0 0 2px ${ex.solid}` : undefined,
            }
          : rest
            ? {
                backgroundImage:
                  "repeating-linear-gradient(135deg, transparent 0 7px, color-mix(in srgb, var(--muted) 12%, transparent) 7px 8px)",
              }
            : undefined
      }
    >
      <button
        onClick={onOpen}
        className="group/day mx-1 mt-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-left hover:bg-hover"
        title="Open this day"
      >
        <span
          className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums ${
            today ? "bg-accent font-semibold text-accent-fg" : active ? "font-medium" : "text-muted"
          }`}
        >
          {d.getDate()}
        </span>
        {phone && <span className="text-sm font-medium">{WEEK[(d.getDay() + 6) % 7]}</span>}
        {showMonth && <span className="text-xs text-muted">{d.toLocaleDateString("en-GB", { month: "short" })}</span>}
        {rest && <span className="text-[10px] font-medium uppercase tracking-wide text-muted">Rest</span>}
        <Maximize2
          size={12}
          className="ml-auto text-muted opacity-0 transition-opacity group-hover/day:opacity-100 print:hidden"
          aria-hidden
        />
      </button>
      {dayExams.map((e) => (
        <button
          key={e.id}
          onClick={onOpen}
          className="mx-1.5 mt-1 flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 text-left text-[11px] font-semibold"
          style={{ background: ex.solid, color: ex.on }}
          title={`Exam${e.time ? " at " + e.time : ""}${e.location ? ", " + e.location : ""}`}
        >
          <ExamIcon courseId={e.course_id} size={11} color={ex.on} />
          <span className="truncate">
            {e.time && `${e.time} `}
            {e.title || courses.find((c) => c.id === e.course_id)?.name}
          </span>
        </button>
      ))}
      <div
        className={phone && slots.length <= 3 ? "grid gap-1 p-1" : "flex flex-auto flex-col gap-px p-1"}
        style={
          phone && slots.length <= 3 ? { gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` } : undefined
        }
      >
        {slots.map((name, s) => (
          <SlotArea key={s} date={date} slot={s} slots={slots.length} name={slots.length > 1 ? name : null} />
        ))}
      </div>
    </div>
  );
}

export function SlotArea({
  date,
  slot,
  slots,
  name,
}: {
  date: string;
  slot: number;
  slots: number;
  name: string | null;
}) {
  const blocks = usePlanBlocks();
  const { setNodeRef, isOver } = useDroppable({ id: `cell|${date}|${slot}` });
  const here = blocks.filter((b) => b.date === date && Math.min(b.slot, slots - 1) === slot);
  return (
    <div
      ref={setNodeRef}
      className={`group/cell flex min-h-7 flex-auto flex-col gap-0.5 rounded-md p-0.5 ${isOver ? "bg-hover ring-1 ring-accent" : ""}`}
    >
      {name && (
        <div className="flex items-center justify-between px-0.5 text-[10px] uppercase tracking-wide text-muted">
          <span className="truncate">{name}</span>
          <AddBlock date={date} slot={slot} />
        </div>
      )}
      {here.map((b) => (
        <BlockChip key={b.id} block={b} compact />
      ))}
      {!name && <AddBlock date={date} slot={slot} />}
    </div>
  );
}

// ---------------------------------------------------------------------
// One day in full
// ---------------------------------------------------------------------

export function DayModal({
  date,
  slots,
  onDate,
  onClose,
}: {
  date: string;
  slots: string[];
  onDate: (d: string) => void;
  onClose: () => void;
}) {
  const { exams, courses, profile, setProfile } = useData();
  const blocks = usePlanBlocks();
  const dayExams = exams.filter((e) => e.date === date);
  const ex = examColors(profile?.plan_exam_color);
  const weekdayRest = restWeekdays(profile).includes(new Date(date + "T12:00").getDay());
  const dateRest = !!profile?.plan_rest_dates?.includes(date);
  const toggleRest = () => {
    const list = profile?.plan_rest_dates ?? [];
    setProfile({
      plan_rest_dates: dateRest ? list.filter((d) => d !== date) : [...list.filter((d) => d >= todayISO()), date],
    });
  };
  const title = new Date(date + "T12:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const total = blocks.filter((b) => b.date === date);
  const estStudy = total.filter((b) => b.kind !== "sport").reduce((a, b) => a + (b.est ?? 0), 0);
  const estSport = total.filter((b) => b.kind === "sport").reduce((a, b) => a + (b.est ?? 0), 0);
  return (
    <Modal title={title} onClose={onClose} width={620}>
      <div className="-mt-2 mb-4 flex items-center gap-2 text-sm text-muted">
        <button className="btn px-2 py-1" onClick={() => onDate(addDays(date, -1))} title="Previous day">
          <ChevronLeft size={14} />
        </button>
        <button className="btn px-2 py-1" onClick={() => onDate(addDays(date, 1))} title="Next day">
          <ChevronRight size={14} />
        </button>
        <span className="ml-1">
          {total.length} {total.length === 1 ? "block" : "blocks"} planned
          {total.length > 0 && `, ${total.filter((b) => b.done).length} done`}
          {estStudy > 0 && ` · ~${formatEst(estStudy)} study`}
          {estSport > 0 && ` · ~${formatEst(estSport)} sport`}
        </span>
        <label
          className="ml-auto flex items-center gap-1.5 text-sm"
          title={weekdayRest ? "Change weekly rest days under Day parts" : undefined}
        >
          <input type="checkbox" checked={weekdayRest || dateRest} disabled={weekdayRest} onChange={toggleRest} />
          Rest day
        </label>
      </div>
      {dayExams.map((e) => {
        const c = courses.find((x) => x.id === e.course_id);
        return (
          <div
            key={e.id}
            className="mb-3 flex items-center gap-3 rounded-lg px-3 py-2"
            style={{ background: ex.soft, color: ex.text }}
          >
            <ExamIcon courseId={e.course_id} size={18} color={ex.solid} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Exam: {e.title || c?.name}</div>
              <div className="text-sm opacity-80">
                {[e.time, e.location].filter(Boolean).join(" · ") || "No time set"}
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex flex-col gap-4">
        {slots.map((name, s) => {
          const here = blocks.filter((b) => b.date === date && Math.min(b.slot, slots.length - 1) === s);
          return (
            <section key={s}>
              <div className="mb-1.5 flex items-center justify-between border-b border-line pb-1">
                <h3 className="text-sm font-semibold">{name}</h3>
                <AddBlock date={date} slot={s} labeled />
              </div>
              {here.length === 0 ? (
                <p className="py-1 text-sm text-muted">Nothing planned.</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {here.map((b) => (
                    <BlockDetail key={b.id} block={b} slots={slots} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}

export function BlockDetail({ block, slots }: { block: PlanBlock; slots: string[] }) {
  const { courses, chapters, lessons, exams, update, remove, toggleBlockDone } = useData();
  const [editing, setEditing] = useState(false);
  const sport = block.kind === "sport";
  const course = courses.find((c) => c.id === block.course_id);
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const exam = sport ? undefined : exams.find((e) => e.course_id === block.course_id && e.date >= block.date);
  const color = sport ? SPORT_COLOR : (course?.color ?? "gray");
  return (
    <div className="flex items-start gap-3 rounded-lg border border-line p-2.5">
      <button
        onClick={(e) => celebrate(toggleBlockDone(block), e.currentTarget)}
        className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border border-line"
        style={
          block.done ? { background: "var(--st-ready)", borderColor: "var(--st-ready)", color: "#fff" } : undefined
        }
        title={block.done ? "Mark as not done" : "Mark as done"}
        aria-pressed={block.done}
      >
        {block.done && <Check size={12} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 font-medium ${block.done ? "text-muted line-through" : ""}`}>
          {sport && <Icon value={block.icon || DEFAULT_SPORT_ICON} size={16} />}
          {blockLabel(block, course, chapter, lesson)}
        </div>
        {sport && block.note && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{block.note}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="tag" style={{ background: tagBg(color), color: tagFg(color) }}>
            {block.kind === "review" ? (
              <>
                <RotateCcw size={11} /> Review
              </>
            ) : block.kind === "study" ? (
              "Study"
            ) : sport ? (
              "Sport · not in stats"
            ) : (
              "Other"
            )}
          </span>
          {course && (
            <span className="flex items-center gap-1 text-muted">
              <Icon value={course.icon} size={12} /> {course.name}
            </span>
          )}
          {chapter && <ChapterStatusLabel status={chapter.status} />}
          {lesson && <LessonStatusLabel status={lesson.status} />}
          {exam &&
            (() => {
              const n = Math.max(0, daysUntil(exam.date) - daysUntil(block.date));
              return (
                <span className="text-muted">
                  · exam {n === 0 ? "the same day" : n === 1 ? "the next day" : `${n} days later`}
                </span>
              );
            })()}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <span>Takes about</span>
          <EstPicker compact value={block.est} onChange={(est) => update("blocks", block.id, { est })} />
        </div>
      </div>
      {sport && (
        <button className="icon-btn" title="Edit" onClick={() => setEditing(true)}>
          <Pencil size={13} />
        </button>
      )}
      {editing && <SportDialog date={block.date} slot={block.slot} block={block} onClose={() => setEditing(false)} />}
      {slots.length > 1 && (
        <select
          className="input w-auto py-0.5 text-xs"
          value={Math.min(block.slot, slots.length - 1)}
          onChange={(e) => update("blocks", block.id, { slot: Number(e.target.value) })}
          title="Move to another part of the day"
        >
          {slots.map((n, i) => (
            <option key={i} value={i}>
              {n}
            </option>
          ))}
        </select>
      )}
      <button className="icon-btn" title="Remove" onClick={() => remove("blocks", block.id)}>
        <Trash2 size={14} />
      </button>
    </div>
  );
}

export function celebrate(status: string | null, el: HTMLElement) {
  if (status !== "ready" && status !== "mastered") return;
  const r = el.getBoundingClientRect();
  confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, status === "mastered" ? "big" : "small");
}

export function blockLabel(b: PlanBlock, course: Course | undefined, chapter: Chapter | undefined, lesson?: Lesson) {
  if (b.kind === "custom") return b.text || "Something else";
  if (b.kind === "sport") return b.text || "Sport";
  if (chapter) return chapter.title;
  if (lesson) return lesson.title;
  return course ? "Whole course" : "Chapter";
}

export function BlockChip({ block, compact = false }: { block: PlanBlock; compact?: boolean }) {
  const { courses, chapters, lessons, remove, toggleBlockDone, profile } = useData();
  const course = courses.find((c) => c.id === block.course_id);
  const fade = block.done && profile?.plan_dim_done !== false;
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: block.id });
  const sport = block.kind === "sport";
  const color = sport ? SPORT_COLOR : (course?.color ?? "gray");
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{
        transform: CSS.Translate.toString(transform),
        background: tagBg(color),
        color: tagFg(color),
        zIndex: isDragging ? 20 : undefined,
      }}
      className={`group/chip relative flex cursor-grab touch-manipulation select-none items-start gap-1.5 rounded-md px-1.5 py-1 text-xs shadow-sm active:cursor-grabbing print:shadow-none ${
        isDragging ? "opacity-80 shadow-lg" : fade ? "opacity-50" : ""
      }`}
    >
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => celebrate(toggleBlockDone(block), e.currentTarget)}
        className="mt-px flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-current"
        title={block.done ? "Mark as not done" : "Mark as done"}
        aria-pressed={block.done}
      >
        {block.done && <Check size={10} strokeWidth={3} />}
      </button>
      <div
        className={`min-w-0 flex-1 leading-tight ${block.done ? "line-through opacity-60" : ""}`}
        title={`${block.kind === "review" ? "Review: " : ""}${blockLabel(block, course, chapter, lesson)}${course ? " · " + course.name : ""}${block.note ? "\n" + block.note : ""}${block.est ? `\nAbout ${formatEst(block.est)}` : ""}`}
      >
        <div className={`font-medium ${compact ? "truncate" : ""}`}>
          {sport && <Icon value={block.icon || DEFAULT_SPORT_ICON} size={11} className="mr-0.5 align-[-1px]" />}
          {block.kind === "review" && <RotateCcw size={10} className="mr-0.5 inline align-[-1px]" />}
          {block.kind === "review" ? "Review: " : ""}
          {blockLabel(block, course, chapter, lesson)}
        </div>
        {course && block.kind !== "custom" && !sport && !compact && (
          <div className="truncate opacity-75">{course.name}</div>
        )}
        {block.est != null && <EstBadge minutes={block.est} className="mt-px text-[10px] opacity-75" />}
      </div>
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => remove("blocks", block.id)}
        className="hidden shrink-0 opacity-70 hover:opacity-100 group-hover/chip:block print:hidden"
        title="Remove"
      >
        <X size={12} />
      </button>
    </div>
  );
}

export function AddBlock({ date, slot, labeled = false }: { date: string; slot: number; labeled?: boolean }) {
  const { exams, courses, chapters, lessons, insert, profile } = useData();
  const kind = usePlanKind();
  // The week planner can always use chapters and lessons; the exam planner follows "What can I plan?".
  const what = kind === "week" ? "both" : (profile?.plan_what ?? "chapters");
  const [pickLessons, setPickLessons] = useState(what === "lessons");
  // Suggest the course of the next exam after this day.
  const nextExam = exams.find((e) => e.date >= date && e.course_id);
  const [courseId, setCourseId] = useState<string>(nextExam?.course_id ?? courses[0]?.id ?? "");
  const [review, setReview] = useState(false);
  const [text, setText] = useState("");
  const [est, setEst] = useState<number | null>(null);
  const [sportOpen, setSportOpen] = useState(false);
  const examCourseIds = [...new Set(exams.map((e) => e.course_id).filter(Boolean))] as string[];
  const courseList = [
    ...courses.filter((c) => examCourseIds.includes(c.id)),
    ...courses.filter((c) => !examCourseIds.includes(c.id)),
  ];
  const list = chapters.filter((c) => c.course_id === courseId);
  const lessonList = lessons.filter((l) => l.course_id === courseId);
  const showLessons = what === "lessons" || (what === "both" && pickLessons);
  const add = (b: Partial<PlanBlock>, close: () => void) => {
    insert("blocks", {
      date,
      slot,
      done: false,
      course_id: null,
      chapter_id: null,
      ...(kind === "week" ? { plan: "week" as const } : {}),
      ...(est != null && { est }),
      ...b,
    });
    close();
  };

  return (
    <>
      <Popover
        width={320}
        trigger={({ toggle, open }) =>
          labeled ? (
            <button onClick={toggle} className="btn px-2 py-0.5 text-xs">
              <Plus size={12} /> Add
            </button>
          ) : (
            <button
              onClick={toggle}
              className={`flex h-5 min-w-5 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-text print:hidden ${
                open ? "bg-hover" : "opacity-0 focus:opacity-100 group-hover/cell:opacity-100"
              }`}
              title="Plan something"
              aria-label={`Plan something on ${date}`}
            >
              <Plus size={14} />
            </button>
          )
        }
      >
        {(close) => (
          <div className="p-1.5">
            <select className="input mb-2 py-1 text-sm" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {courseList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {examCourseIds.includes(c.id) ? " · exam" : ""}
                </option>
              ))}
            </select>
            <div className="mb-2 grid grid-cols-2 rounded-md border border-line p-0.5 text-sm">
              {[false, true].map((r) => (
                <button
                  key={String(r)}
                  onClick={() => setReview(r)}
                  className={`rounded px-2 py-1 ${review === r ? "bg-hover font-medium" : "text-muted"}`}
                >
                  {r ? "Review" : "Study"}
                </button>
              ))}
            </div>
            {what === "both" && (
              <div className="mb-2 grid grid-cols-2 rounded-md border border-line p-0.5 text-sm">
                {[false, true].map((l) => (
                  <button
                    key={String(l)}
                    onClick={() => setPickLessons(l)}
                    className={`rounded px-2 py-1 ${pickLessons === l ? "bg-hover font-medium" : "text-muted"}`}
                  >
                    {l ? "Lessons" : "Chapters"}
                  </button>
                ))}
              </div>
            )}
            <div className="max-h-60 overflow-y-auto">
              <button
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                onClick={() => add({ course_id: courseId, kind: review ? "review" : "study" }, close)}
              >
                <span className="w-[68px] shrink-0 text-center text-[11px] text-muted">all</span>
                {review ? "Review the whole course" : "Whole course"}
              </button>
              {showLessons && lessonList.length === 0 && (
                <p className="px-2 py-1.5 text-xs text-muted">
                  This course has no lessons yet. Add them on its course card.
                </p>
              )}
              {showLessons &&
                lessonList.map((l) => (
                  <button
                    key={l.id}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                    onClick={() =>
                      add({ course_id: courseId, lesson_id: l.id, kind: review ? "review" : "study" }, close)
                    }
                  >
                    <LessonStatusLabel status={l.status} />
                    <span className="min-w-0 flex-1 truncate">{l.title}</span>
                    {l.date && <span className="text-xs text-muted">{formatLessonDate(l.date)}</span>}
                  </button>
                ))}
              {!showLessons &&
                list.map((ch) => (
                  <button
                    key={ch.id}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                    onClick={() =>
                      add({ course_id: courseId, chapter_id: ch.id, kind: review ? "review" : "study" }, close)
                    }
                  >
                    <ChapterStatusLabel status={ch.status} />
                    <span className="min-w-0 flex-1 truncate">{ch.title}</span>
                  </button>
                ))}
            </div>
            <div className="mt-2 border-t border-line pt-2">
              <input
                className="input py-1 text-sm"
                placeholder="Something else… (press Enter)"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && text.trim()) {
                    add({ kind: "custom", text: text.trim(), course_id: null }, close);
                    setText("");
                  }
                }}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <span className="shrink-0">Takes</span>
              <EstPicker compact value={est} onChange={setEst} />
            </div>
            {kind === "week" && (
              <button
                className="mt-2 flex w-full items-center gap-2 rounded-md border border-dashed border-line px-2 py-1.5 text-left text-sm hover:bg-hover"
                onClick={() => {
                  close();
                  setSportOpen(true);
                }}
              >
                <span aria-hidden>{DEFAULT_SPORT_ICON}</span>
                Sport or exercise…
                <span className="ml-auto text-[11px] text-muted">not in stats</span>
              </button>
            )}
          </div>
        )}
      </Popover>
      {sportOpen && <SportDialog date={date} slot={slot} onClose={() => setSportOpen(false)} />}
    </>
  );
}
