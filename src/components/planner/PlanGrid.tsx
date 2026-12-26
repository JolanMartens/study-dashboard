"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarCheck,
  CalendarClock,
  Clock,
  Dumbbell,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pencil,
  Plus,
  RotateCcw,
  Rows2,
  Rows3,
  Rows4,
  Trash2,
  X,
} from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, isRestDay, restWeekdays, slotsFor } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import { isCustomColor, tagBg, tagFg } from "@/lib/constants";
import type {
  CalDensity,
  Chapter,
  ChapterStatus,
  Course,
  Lesson,
  LessonStatus,
  PlanBlock,
  TagColor,
} from "@/lib/types";
import { CHAPTER_STATUSES, NEXT_CHAPTER_STATUS } from "@/lib/constants";
import { LESSON_STATUSES, NEXT_LESSON_STATUS } from "@/lib/lessons";
import { LessonStatusLabel } from "@/components/courses/Lessons";
import { formatLessonDate } from "@/lib/lessons";
import { Modal, Popover } from "@/components/ui";
import { SortableList } from "@/components/Sortable";
import { Icon } from "@/components/Icon";
import { ChapterStatusLabel } from "@/components/courses/CourseCard";
import { useIsPhone } from "@/lib/useIsPhone";
import { formatEst } from "@/lib/stats";
import {
  DEFAULT_SPORT_ICON,
  EstBadge,
  EstPicker,
  SPORT_COLOR,
  SportDialog,
  sportColor,
  useShowEst,
} from "./SportDialog";
import { dateLocale, t, tx } from "@/lib/i18n";

/**
 * The planner grid, shared by the exam planner and the week planner (My Day).
 * Both store blocks in the same table: week planner blocks have plan "week".
 */
export type PlanKind = "exam" | "week";
const KindCtx = createContext<PlanKind>("exam");
export const PlanKindProvider = KindCtx.Provider;
export const usePlanKind = () => useContext(KindCtx);

export const isWeekBlock = (b: PlanBlock) => b.plan === "week";

/** Week planner: also show the exam plan's blocks (the "Exam plan" toggle on My Day). */
const ExamOverlayCtx = createContext(false);
export const ExamOverlayProvider = ExamOverlayCtx.Provider;

/** The blocks of the planner you're in (plus the exam plan's in the week planner when you turned that on). */
export function usePlanBlocks() {
  const { blocks } = useData();
  const kind = usePlanKind();
  const overlay = useContext(ExamOverlayCtx);
  return blocks.filter((b) => (kind === "week" ? overlay || isWeekBlock(b) : !isWeekBlock(b)));
}

/** True for an exam plan block shown in the week planner: it belongs to the Exams page, so it looks different. */
export function useFromExamPlan(b: PlanBlock) {
  return usePlanKind() === "week" && !isWeekBlock(b);
}

export const FROM_EXAM_HINT = t("From your exam plan (Exams page)");

/** Compact view: blocks shown per day before "+N other tasks". */
export const MAX_COMPACT = 3;

/** How dense the planner calendar is; each planner remembers its own. */
export function useCalDensity(kind: PlanKind): [CalDensity, (d: CalDensity) => void] {
  const { profile, setProfile } = useData();
  const key = kind === "week" ? "week_density" : "plan_density";
  const old = kind === "week" ? profile?.week_compact : profile?.plan_compact;
  return [profile?.[key] ?? (old ? "compact" : "standard"), (d) => setProfile({ [key]: d })];
}

const DENSITIES: { id: CalDensity; label: string; icon: typeof Rows3; title: string }[] = [
  { id: "compact", label: t("Compact"), icon: Rows4, title: t("One line per block, at most 3 per day") },
  { id: "standard", label: t("Standard"), icon: Rows3, title: t("Every block, long names cut off") },
  { id: "full", label: t("Full"), icon: Rows2, title: t("Every block with its full name") },
];

/** Compact | Standard | Full for the planner calendar (icons only on phones). */
export function CalDensitySwitch({ kind, className = "" }: { kind: PlanKind; className?: string }) {
  const [density, setDensity] = useCalDensity(kind);
  return (
    <div
      className={`flex rounded-lg bg-hover p-0.5 text-sm print:hidden ${className}`}
      role="group"
      aria-label={t("Calendar view")}
    >
      {DENSITIES.map(({ id, label, icon: I, title }) => (
        <button
          key={id}
          onClick={() => setDensity(id)}
          aria-pressed={density === id}
          aria-label={label}
          title={`${label}: ${title}`}
          className={`flex items-center gap-1 rounded-md px-2 py-1 ${density === id ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text"}`}
        >
          <I size={14} className="sm:hidden" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

export const WEEK = [t("Mon"), t("Tue"), t("Wed"), t("Thu"), t("Fri"), t("Sat"), t("Sun")];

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
  density = "standard",
}: {
  days: string[];
  from: string;
  slots: string[];
  onOpen: (d: string) => void;
  /** Compact: one-line blocks and at most MAX_COMPACT per day, with a "+N other tasks" link to the day. */
  density?: CalDensity;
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
          <DayCell key={d} date={d} slots={slots} active firstOfRow phone density={density} onOpen={() => onOpen(d)} />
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
              density={density}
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
  density = "standard",
  onOpen,
}: {
  date: string;
  slots: string[];
  active: boolean;
  firstOfRow: boolean;
  /** One row in the phone list: shows the weekday and no fixed height */
  phone?: boolean;
  density?: CalDensity;
  onOpen: () => void;
}) {
  const { exams, courses, profile } = useData();
  const blocks = usePlanBlocks();
  const compact = density === "compact";
  // Compact view: the first few blocks of the day (in part-of-day order), the rest behind "+N other tasks".
  const dayBlocks = compact
    ? slots.flatMap((_, s) => blocks.filter((b) => b.date === date && Math.min(b.slot, slots.length - 1) === s))
    : [];
  const visible = compact ? new Set(dayBlocks.slice(0, MAX_COMPACT).map((b) => b.id)) : undefined;
  const hidden = compact ? Math.max(0, dayBlocks.length - MAX_COMPACT) : 0;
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
        title={t("Open this day")}
      >
        <span
          className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums ${
            today ? "bg-accent font-semibold text-accent-fg" : active ? "font-medium" : "text-muted"
          }`}
        >
          {d.getDate()}
        </span>
        {phone && <span className="text-sm font-medium">{WEEK[(d.getDay() + 6) % 7]}</span>}
        {showMonth && (
          <span className="text-xs text-muted">{d.toLocaleDateString(dateLocale(), { month: "short" })}</span>
        )}
        {rest && <span className="text-[10px] font-medium uppercase tracking-wide text-muted">{t("Rest")}</span>}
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
          title={t("Exam{v}{v2}", { v: e.time ? t(" at ") + e.time : "", v2: e.location ? ", " + e.location : "" })}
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
          <SlotArea
            key={s}
            date={date}
            slot={s}
            slots={slots.length}
            name={slots.length > 1 ? name : null}
            visible={visible}
            density={density}
          />
        ))}
      </div>
      {hidden > 0 && (
        <button
          onClick={onOpen}
          className="mx-1.5 mb-1.5 -mt-0.5 self-start rounded px-1 text-left text-[11px] font-medium text-muted hover:bg-hover hover:text-text print:hidden"
          title={t("Open this day")}
        >
          {t("+{hidden} other {v}", { hidden: hidden, v: hidden === 1 ? t("task") : t("tasks") })}
        </button>
      )}
    </div>
  );
}

export function SlotArea({
  date,
  slot,
  slots,
  name,
  visible,
  density = "standard",
}: {
  date: string;
  slot: number;
  slots: number;
  name: string | null;
  /** Compact view: only these blocks show (the others are behind "+N other tasks"). */
  visible?: Set<string>;
  density?: CalDensity;
}) {
  const blocks = usePlanBlocks();
  const { setNodeRef, isOver } = useDroppable({ id: `cell|${date}|${slot}` });
  const here = blocks.filter(
    (b) => b.date === date && Math.min(b.slot, slots - 1) === slot && (!visible || visible.has(b.id)),
  );
  return (
    <div
      ref={setNodeRef}
      // Only the last part of the day stretches to the bottom of the cell, so the next part sits
      // right under the blocks above it instead of halfway down a tall day.
      className={`group/cell flex min-h-7 flex-col gap-1 rounded-md p-0.5 ${slot === slots - 1 ? "flex-auto" : ""} ${isOver ? "bg-hover ring-1 ring-accent" : ""}`}
    >
      {name && (
        <div className="flex items-center justify-between px-0.5 text-[10px] uppercase tracking-wide text-muted">
          <span className="truncate">{name}</span>
          <AddBlock date={date} slot={slot} />
        </div>
      )}
      {here.map((b) => (
        <BlockChip key={b.id} block={b} compact density={density} />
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
  const { exams, courses, profile, setProfile, reorder } = useData();
  const blocks = usePlanBlocks();
  const kind = usePlanKind();
  const showEst = useShowEst();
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
  const title = new Date(date + "T12:00").toLocaleDateString(dateLocale(), {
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
        <button className="btn px-2 py-1" onClick={() => onDate(addDays(date, -1))} title={t("Previous day")}>
          <ChevronLeft size={14} />
        </button>
        <button className="btn px-2 py-1" onClick={() => onDate(addDays(date, 1))} title={t("Next day")}>
          <ChevronRight size={14} />
        </button>
        <span className="ml-1">
          {tx("{length} {v} planned{v2}{v3}{v4}", {
            length: total.length,
            v: total.length === 1 ? t("block") : t("blocks"),
            v2: total.length > 0 && t(", {length} done", { length: total.filter((b) => b.done).length }),
            v3: showEst && estStudy > 0 && t(" · ~{formatEst} study", { formatEst: formatEst(estStudy) }),
            v4: showEst && estSport > 0 && t(" · ~{formatEst} sport", { formatEst: formatEst(estSport) }),
          })}
        </span>
        <label
          className="ml-auto flex items-center gap-1.5 text-sm"
          title={weekdayRest ? t("Change weekly rest days under Day parts") : undefined}
        >
          <input type="checkbox" checked={weekdayRest || dateRest} disabled={weekdayRest} onChange={toggleRest} />
          {t("Rest day")}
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
              <div className="font-semibold">{t("Exam: {v}", { v: e.title || c?.name })}</div>
              <div className="text-sm opacity-80">
                {[e.time, e.location].filter(Boolean).join(" · ") || t("No time set")}
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex flex-col gap-4">
        {slots.map((name, s) => {
          const all = blocks.filter((b) => b.date === date && Math.min(b.slot, slots.length - 1) === s);
          const here = all.filter((b) => kind !== "week" || isWeekBlock(b));
          const fromExam = all.filter((b) => kind === "week" && !isWeekBlock(b));
          return (
            <section key={s}>
              <div className="mb-1.5 flex items-center justify-between border-b border-line pb-1">
                <h3 className="text-sm font-semibold">{name}</h3>
                <AddBlock date={date} slot={s} labeled />
              </div>
              {all.length === 0 ? (
                <p className="py-1 text-sm text-muted">{t("Nothing planned.")}</p>
              ) : (
                <>
                  <SortableList
                    items={here}
                    className="flex flex-col gap-1"
                    onReorder={(ids) => reorder("blocks", ids)}
                    renderItem={(b, handle) => <BlockRow block={b} slots={slots} handle={handle} />}
                  />
                  {fromExam.length > 0 && (
                    <div className={`flex flex-col gap-1 ${here.length ? "mt-1" : ""}`}>
                      {fromExam.map((b) => (
                        <BlockRow
                          key={b.id}
                          block={b}
                          slots={slots}
                          handle={
                            <span className="flex w-5 shrink-0 justify-center text-muted" title={FROM_EXAM_HINT}>
                              <CalendarCheck size={13} />
                            </span>
                          }
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}

/**
 * One planned block in the day window, on one line so a whole day fits and is easy to reorder:
 * grip, tick, name (opens the block), course, estimate (a click edits it), part of the day, remove.
 */
function BlockRow({ block, slots, handle }: { block: PlanBlock; slots: string[]; handle: React.ReactNode }) {
  const { courses, chapters, lessons, update, remove, toggleBlockDone } = useData();
  const [open, setOpen] = useState(false);
  const showEst = useShowEst();
  const isPhone = useIsPhone();
  const sport = block.kind === "sport";
  const fromExam = useFromExamPlan(block);
  const { profile } = useData();
  // An exam plan block keeps its own parts of the day (the exam planner's).
  const ownSlots = fromExam ? slotsFor(profile, "exam") : slots;
  const course = courses.find((c) => c.id === block.course_id);
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const color = sport ? sportColor(block.icon) : (course?.color ?? "gray");
  const label = blockLabel(block, course, chapter, lesson);
  const showCourse = course && block.kind !== "custom" && !sport && label !== course.name;
  return (
    <div
      className={`flex min-h-9 items-center gap-1.5 rounded-md border py-1 pl-1 pr-1 text-sm ${
        fromExam ? "border-dashed border-line bg-transparent" : "border-line bg-surface"
      }`}
      style={{ borderLeft: `3px ${fromExam ? "dashed" : "solid"} ${tagFg(color)}` }}
      title={fromExam ? FROM_EXAM_HINT : undefined}
    >
      {handle}
      <button
        onClick={(e) => celebrate(toggleBlockDone(block), e.currentTarget)}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line"
        style={
          block.done ? { background: "var(--st-ready)", borderColor: "var(--st-ready)", color: "#fff" } : undefined
        }
        title={block.done ? t("Mark as not done") : t("Mark as done")}
        aria-pressed={block.done}
      >
        {block.done && <Check size={11} strokeWidth={3} />}
      </button>
      <button
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-0.5 text-left hover:bg-hover"
        title={t("{v}{label}{v2}\nOpen for notes and details", {
          v: block.kind === "review" ? t("Review: ") : "",
          label: label,
          v2: course && label !== course.name ? " · " + course.name : "",
        })}
      >
        {sport && <Icon value={block.icon || DEFAULT_SPORT_ICON} size={14} />}
        {block.kind === "review" && <RotateCcw size={12} className="shrink-0 text-muted" aria-label={t("Review")} />}
        <span className={`min-w-0 truncate font-medium ${block.done ? "text-muted line-through" : ""}`}>{label}</span>
        {showCourse && !isPhone && (
          <span className="flex min-w-0 shrink-[2] items-center gap-1 truncate text-xs text-muted">
            <Icon value={course.icon} size={11} />
            <span className="truncate">{course.name}</span>
          </span>
        )}
      </button>
      {showEst && (
        <Popover
          width={280}
          align="right"
          trigger={({ toggle, open: o }) => (
            <button
              onClick={toggle}
              className={`flex h-6 shrink-0 items-center gap-0.5 rounded px-1 text-xs tabular-nums hover:bg-hover ${
                o ? "bg-hover" : ""
              } ${block.est != null ? "text-text" : "text-muted"}`}
              title={block.est != null ? t("Estimated time (click to change)") : t("Add an estimated time")}
            >
              <Clock size={12} />
              {block.est != null ? formatEst(block.est) : <Plus size={10} />}
            </button>
          )}
        >
          {() => (
            <div className="p-1.5">
              <div className="mb-1.5 text-xs font-medium text-muted">{t("Estimated time")}</div>
              <EstPicker compact value={block.est} onChange={(est) => update("blocks", block.id, { est })} />
            </div>
          )}
        </Popover>
      )}
      {fromExam && (
        <span className="shrink-0 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
          {t("Exam plan")}
        </span>
      )}
      {slots.length > 1 && !fromExam && (
        <select
          className={`input w-auto shrink-0 py-0.5 pl-1.5 text-xs ${isPhone ? "max-w-20" : "max-w-28"}`}
          value={Math.min(block.slot, slots.length - 1)}
          onChange={(e) => update("blocks", block.id, { slot: Number(e.target.value) })}
          title={t("Move to another part of the day")}
        >
          {slots.map((n, i) => (
            <option key={i} value={i}>
              {n}
            </option>
          ))}
        </select>
      )}
      {!fromExam && (
        <button className="icon-btn h-6 w-6 shrink-0" title={t("Remove")} onClick={() => remove("blocks", block.id)}>
          <Trash2 size={13} />
        </button>
      )}
      {open &&
        createPortal(<BlockModal block={block} slots={ownSlots} onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}

export function BlockDetail({ block, slots }: { block: PlanBlock; slots: string[] }) {
  const { courses, chapters, lessons, exams, update, remove, toggleBlockDone } = useData();
  const [editing, setEditing] = useState(false);
  const showEst = useShowEst();
  const sport = block.kind === "sport";
  const course = courses.find((c) => c.id === block.course_id);
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const exam = sport ? undefined : exams.find((e) => e.course_id === block.course_id && e.date >= block.date);
  const color = sport ? sportColor(block.icon) : (course?.color ?? "gray");
  return (
    <div className="flex items-start gap-3 rounded-lg border border-line p-2.5">
      <button
        onClick={(e) => celebrate(toggleBlockDone(block), e.currentTarget)}
        className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border border-line"
        style={
          block.done ? { background: "var(--st-ready)", borderColor: "var(--st-ready)", color: "#fff" } : undefined
        }
        title={block.done ? t("Mark as not done") : t("Mark as done")}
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
                <RotateCcw size={11} /> {t("Review")}
              </>
            ) : block.kind === "study" ? (
              t("Study")
            ) : sport ? (
              t("Sport · not in stats")
            ) : (
              t("Other")
            )}
          </span>
          {course && blockLabel(block, course, chapter, lesson) !== course.name && (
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
                  {t("· exam {v}", {
                    v: n === 0 ? t("the same day") : n === 1 ? t("the next day") : t("{n} days later", { n: n }),
                  })}
                </span>
              );
            })()}
        </div>
        {showEst && (
          <div className="mt-2 text-xs text-muted">
            <div className="mb-1">{t("Estimated time")}</div>
            <EstPicker compact value={block.est} onChange={(est) => update("blocks", block.id, { est })} />
          </div>
        )}
      </div>
      {sport && (
        <button className="icon-btn" title={t("Edit")} onClick={() => setEditing(true)}>
          <Pencil size={13} />
        </button>
      )}
      {editing && <SportDialog date={block.date} slot={block.slot} block={block} onClose={() => setEditing(false)} />}
      {slots.length > 1 && (
        <select
          className="input w-auto py-0.5 text-xs"
          value={Math.min(block.slot, slots.length - 1)}
          onChange={(e) => update("blocks", block.id, { slot: Number(e.target.value) })}
          title={t("Move to another part of the day")}
        >
          {slots.map((n, i) => (
            <option key={i} value={i}>
              {n}
            </option>
          ))}
        </select>
      )}
      <button className="icon-btn" title={t("Remove")} onClick={() => remove("blocks", block.id)}>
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
  if (b.kind === "custom") return b.text || t("Something else");
  if (b.kind === "sport") return b.text || t("Sport");
  if (chapter) return chapter.title;
  if (lesson) return lesson.title;
  // Your own task for the course (exercises, old exams…).
  if (b.text) return b.text;
  return course?.name ?? t("Chapter");
}

/** The label with its course in front, for the timer. A block for the whole course is just the course's name. */
export function timerLabel(b: PlanBlock, course: Course | undefined, chapter: Chapter | undefined, lesson?: Lesson) {
  const label = blockLabel(b, course, chapter, lesson);
  const prefix = course && b.kind !== "custom" && label !== course.name ? `${course.name} · ` : "";
  return prefix + (b.kind === "review" ? "Review: " : "") + label;
}

export function BlockChip({
  block,
  compact = false,
  density = "standard",
}: {
  block: PlanBlock;
  /** In the calendar: no course line under the name. */
  compact?: boolean;
  /** Compact: name and estimate on one line. Standard: name cut off with "…". Full: name wraps. */
  density?: CalDensity;
}) {
  const oneLine = density === "compact";
  const { courses, chapters, lessons, remove, toggleBlockDone, profile } = useData();
  const course = courses.find((c) => c.id === block.course_id);
  const fade = block.done && profile?.plan_dim_done !== false;
  const showEst = profile?.plan_est !== false;
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const label = blockLabel(block, course, chapter, lesson);
  const fromExam = useFromExamPlan(block);
  // Exam plan blocks stay put in the week planner: move them on the Exams page.
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: block.id,
    disabled: fromExam,
  });
  const sport = block.kind === "sport";
  const color = sport ? sportColor(block.icon) : (course?.color ?? "gray");
  const planKind = usePlanKind();
  const kind = fromExam ? "exam" : planKind;
  const [open, setOpen] = useState(false);
  // A drop ends with a click on the chip; don't open it then.
  const lastDrag = useRef(0);
  const wasDragging = useRef(false);
  useEffect(() => {
    if (wasDragging.current && !isDragging) lastDrag.current = Date.now();
    wasDragging.current = isDragging;
  }, [isDragging]);
  return (
    <>
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        onClick={(e) => {
          if (e.defaultPrevented || Date.now() - lastDrag.current < 300) return;
          setOpen(true);
        }}
        style={{
          transform: CSS.Translate.toString(transform),
          // Exam plan blocks: see-through with a dashed edge, so they read as "not from this planner".
          background: fromExam ? `color-mix(in srgb, ${tagBg(color)} 40%, transparent)` : tagBg(color),
          color: tagFg(color),
          // A thin edge in the block's own color keeps neighbours apart, instead of a dark shadow.
          borderColor: `color-mix(in srgb, ${tagFg(color)} ${fromExam ? 60 : 22}%, transparent)`,
          zIndex: isDragging ? 20 : undefined,
        }}
        className={`group/chip relative flex touch-manipulation select-none items-start gap-1.5 rounded-md border px-1.5 py-1 text-xs ${
          fromExam ? "cursor-pointer border-dashed" : "cursor-grab active:cursor-grabbing"
        } ${isDragging ? "opacity-80 shadow-lg" : fade ? "opacity-50" : ""}`}
      >
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            // Only tick it off: the click mustn't reach the block, which would open its window.
            e.stopPropagation();
            celebrate(toggleBlockDone(block), e.currentTarget);
          }}
          className="mt-px flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-current"
          title={block.done ? t("Mark as not done") : t("Mark as done")}
          aria-pressed={block.done}
        >
          {block.done && <Check size={10} strokeWidth={3} />}
        </button>
        <div
          className={`min-w-0 flex-1 leading-tight ${oneLine ? "flex items-center gap-1" : ""} ${block.done ? "line-through opacity-60" : ""}`}
          title={`${fromExam ? FROM_EXAM_HINT + "\n" : ""}${block.kind === "review" ? "Review: " : ""}${label}${course && label !== course.name ? " · " + course.name : ""}${block.note ? "\n" + block.note : ""}${showEst && block.est ? `\nAbout ${formatEst(block.est)}` : ""}`}
        >
          <div
            className={`font-medium ${oneLine ? "min-w-0 flex-1 truncate" : density === "full" ? "break-words" : "truncate"}`}
          >
            {fromExam && (
              <CalendarCheck size={10} className="mr-0.5 inline align-[-1px]" aria-label={t("From your exam plan")} />
            )}
            {sport && <Icon value={block.icon || DEFAULT_SPORT_ICON} size={11} className="mr-0.5 align-[-1px]" />}
            {block.kind === "review" && <RotateCcw size={10} className="mr-0.5 inline align-[-1px]" />}
            {block.kind === "review" ? t("Review: ") : ""}
            {label}
          </div>
          {course && block.kind !== "custom" && !sport && !compact && label !== course.name && (
            <div className="truncate opacity-75">{course.name}</div>
          )}
          {showEst && block.est != null && (
            <EstBadge minutes={block.est} className={`text-[10px] opacity-75 ${oneLine ? "" : "mt-px"}`} />
          )}
        </div>
        {!fromExam && (
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              remove("blocks", block.id);
            }}
            className="hidden shrink-0 opacity-70 hover:opacity-100 group-hover/chip:block print:hidden"
            title={t("Remove")}
          >
            <X size={12} />
          </button>
        )}
      </div>
      {open && <BlockModal block={block} slots={slotsFor(profile, kind)} onClose={() => setOpen(false)} />}
    </>
  );
}

/** What the plus menu adds for a course: the whole course, one chapter or one lesson. */
/** "task": your own task for the course (exercises, old exams…), not tied to a chapter or lesson. */
type AddTarget =
  { type: "whole" } | { type: "task" } | { type: "chapter"; id: string } | { type: "lesson"; id: string };
/** The plus menu remembers your last pick on this device (no saves to your account needed). */
const ADD_LAST = "plan-add-last";
type AddLast = { courseId?: string; review?: boolean; lessons?: boolean; target?: AddTarget };
const OTHER = "other";

function readAddLast(): AddLast {
  try {
    return JSON.parse(localStorage.getItem(ADD_LAST) ?? "{}");
  } catch {
    return {};
  }
}

export function AddBlock({ date, slot, labeled = false }: { date: string; slot: number; labeled?: boolean }) {
  const kind = usePlanKind();
  const [sportOpen, setSportOpen] = useState(false);
  return (
    <>
      <Popover
        width={300}
        trigger={({ toggle, open }) =>
          labeled ? (
            <button onClick={toggle} className="btn px-2 py-0.5 text-xs">
              <Plus size={12} /> {t("Add")}
            </button>
          ) : (
            <button
              onClick={toggle}
              className={`flex h-5 min-w-5 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-text print:hidden ${
                open ? "bg-hover" : "opacity-0 focus:opacity-100 group-hover/cell:opacity-100"
              }`}
              title={t("Plan something")}
              aria-label={t("Plan something on {date}", { date: date })}
            >
              <Plus size={14} />
            </button>
          )
        }
      >
        {(close) => (
          <AddPanel
            date={date}
            slot={slot}
            close={close}
            onSport={
              kind === "week"
                ? () => {
                    close();
                    setSportOpen(true);
                  }
                : undefined
            }
          />
        )}
      </Popover>
      {sportOpen && <SportDialog date={date} slot={slot} onClose={() => setSportOpen(false)} />}
    </>
  );
}

/**
 * The plus menu: course, then chapter or lesson (each opens a panel on the right), estimated time,
 * and Add. It starts on what you picked last time, with the next chapter ready.
 */
export function AddPanel({
  date,
  slot,
  close,
  onSport,
}: {
  date: string;
  slot: number;
  close: () => void;
  onSport?: () => void;
}) {
  const { exams, courses, chapters, lessons, insert, profile } = useData();
  const kind = usePlanKind();
  const showEst = useShowEst();
  // The week planner can always use chapters and lessons; the exam planner follows "What can I plan?".
  const what = kind === "week" ? "both" : (profile?.plan_what ?? "chapters");
  const examCourseIds = [...new Set(exams.map((e) => e.course_id).filter(Boolean))] as string[];
  const courseList = [
    ...courses.filter((c) => examCourseIds.includes(c.id)),
    ...courses.filter((c) => !examCourseIds.includes(c.id)),
  ];
  const chaptersOf = (id: string) =>
    chapters.filter((c) => c.course_id === id).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const lessonsOf = (id: string) => lessons.filter((l) => l.course_id === id).sort((a, b) => a.sort - b.sort);

  const [start] = useState(() => {
    const last = readAddLast();
    const nextExam = exams.find((e) => e.date >= date && e.course_id);
    const courseId =
      last.courseId === OTHER
        ? OTHER
        : courses.some((c) => c.id === last.courseId)
          ? last.courseId!
          : (nextExam?.course_id ?? courseList[0]?.id ?? OTHER);
    // After "Chapter 1" you probably plan "Chapter 2" next.
    let target: AddTarget = { type: "whole" };
    const t = last.target;
    if (t?.type === "task" && courseId === last.courseId) target = t;
    else if (t && t.type !== "whole" && t.type !== "task" && courseId === last.courseId) {
      const list: { id: string }[] = t.type === "chapter" ? chaptersOf(courseId) : lessonsOf(courseId);
      const i = list.findIndex((x) => x.id === t.id);
      if (i >= 0) target = { type: t.type, id: (list[i + 1] ?? list[i]).id };
    }
    return { courseId, target, review: !!last.review, lessons: !!last.lessons };
  });
  const [courseId, setCourseId] = useState(start.courseId);
  const [target, setTarget] = useState<AddTarget>(start.target);
  const [review, setReview] = useState(start.review);
  const [pickLessons, setPickLessons] = useState(
    what === "lessons" || (what === "both" && (start.target.type === "lesson" || start.lessons)),
  );
  const [text, setText] = useState("");
  const [est, setEst] = useState<number | null>(null);
  // Where the chapter or lesson ends up when you tick the block off; picked again for each chapter or lesson.
  const [goalPick, setGoalPick] = useState<{ key: string; goal: PlanBlock["goal"] }>({ key: "", goal: null });
  const [fly, setFly] = useState<null | "course" | "what">(null);
  const courseBtn = useRef<HTMLButtonElement>(null);
  const whatBtn = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLInputElement>(null);

  const other = courseId === OTHER;
  const course = courses.find((c) => c.id === courseId);
  const showLessons = what === "lessons" || (what === "both" && pickLessons);
  const chapterList = other ? [] : chaptersOf(courseId);
  const lessonList = other ? [] : lessonsOf(courseId);
  const targetLabel =
    target.type === "chapter"
      ? chapters.find((c) => c.id === target.id)?.title
      : target.type === "lesson"
        ? lessons.find((l) => l.id === target.id)?.title
        : null;

  const targetKey = target.type === "whole" || target.type === "task" ? "" : `${target.type}:${target.id}`;
  const goal = goalPick.key === targetKey ? goalPick.goal : null;
  const goalChapter = target.type === "chapter" ? chapters.find((c) => c.id === target.id) : undefined;
  const goalLesson = target.type === "lesson" ? lessons.find((l) => l.id === target.id) : undefined;

  const ownTask = !other && target.type === "task";

  const add = () => {
    if ((other || ownTask) && !text.trim()) return textRef.current?.focus();
    insert("blocks", {
      date,
      slot,
      done: false,
      course_id: null,
      chapter_id: null,
      ...(kind === "week" ? { plan: "week" as const } : {}),
      ...(est != null && { est }),
      ...(other
        ? { kind: "custom" as const, text: text.trim() }
        : {
            course_id: courseId,
            kind: review ? ("review" as const) : ("study" as const),
            ...(ownTask && { text: text.trim() }),
            ...(target.type === "chapter" && { chapter_id: target.id }),
            ...(target.type === "lesson" && { lesson_id: target.id }),
            ...(goal && (goalChapter || goalLesson) && { goal }),
          }),
    });
    try {
      const last: AddLast = {
        courseId,
        review,
        lessons: pickLessons,
        target: targetLabel || target.type === "task" ? target : { type: "whole" },
      };
      localStorage.setItem(ADD_LAST, JSON.stringify(last));
    } catch {}
    close();
  };

  const pickCourse = (id: string) => {
    if (id !== courseId) setTarget((t) => (t.type === "task" ? t : { type: "whole" }));
    setCourseId(id);
    // Straight on to the chapter (or to typing what else you'll do).
    if (id === OTHER) {
      setFly(null);
      setTimeout(() => textRef.current?.focus(), 0);
    } else setFly("what");
  };

  const row =
    "flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-sm hover:bg-hover aria-expanded:border-accent aria-expanded:bg-hover";

  return (
    <div className="flex flex-col gap-2.5 p-1.5">
      <div>
        <div className="mb-1 text-xs font-medium text-muted">{t("Course")}</div>
        <button
          ref={courseBtn}
          className={`${row} border-line`}
          aria-expanded={fly === "course"}
          onClick={() => setFly(fly === "course" ? null : "course")}
        >
          {other ? (
            <Pencil size={15} className="shrink-0 text-muted" />
          ) : (
            course && <Icon value={course.icon} size={16} />
          )}
          <span className="min-w-0 flex-1 truncate">
            {other ? t("Something else") : (course?.name ?? t("Pick a course"))}
          </span>
          <ChevronRight size={15} className="shrink-0 text-muted" />
        </button>
      </div>

      {other ? (
        <div>
          <div className="mb-1 text-xs font-medium text-muted">{t("What will you do?")}</div>
          <input
            ref={textRef}
            className="input py-1.5 text-sm"
            placeholder={t("e.g. Read the paper, groceries… (Enter adds)")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
        </div>
      ) : (
        <div>
          <div className="mb-1 text-xs font-medium text-muted">{t("Chapter / lesson")}</div>
          <button
            ref={whatBtn}
            className={`${row} border-line`}
            aria-expanded={fly === "what"}
            onClick={() => setFly(fly === "what" ? null : "what")}
          >
            <span
              className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${
                review ? "bg-[var(--st-ready-bg)] text-[var(--st-ready-fg)]" : "bg-hover text-muted"
              }`}
            >
              {review ? t("Review") : t("Study")}
            </span>
            <span className="min-w-0 flex-1 truncate">{targetLabel ?? (ownTask ? t("Own task") : course?.name)}</span>
            <ChevronRight size={15} className="shrink-0 text-muted" />
          </button>
        </div>
      )}

      {ownTask && (
        <div>
          <div className="mb-1 text-xs font-medium text-muted">{t("What will you do?")}</div>
          <input
            ref={textRef}
            autoFocus
            className="input py-1.5 text-sm"
            placeholder={t("e.g. Exercises, old exams… (Enter adds)")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
        </div>
      )}

      {!other && (goalChapter || goalLesson) && (
        <GoalPicker
          lesson={!!goalLesson}
          current={(goalChapter?.status ?? goalLesson?.status)!}
          value={goal}
          onChange={(g) => setGoalPick({ key: targetKey, goal: g })}
        />
      )}

      {showEst && (
        <div className="border-t border-line pt-2.5">
          <div className="mb-1.5 flex items-baseline gap-1.5 text-sm font-medium">
            <Clock size={14} className="self-center text-muted" />
            {t("Estimated time")}
            <span className="text-xs font-normal text-muted">{t("optional")}</span>
          </div>
          <EstPicker value={est} onChange={setEst} compact />
        </div>
      )}

      <button className="btn btn-primary justify-center py-1.5" onClick={add}>
        <Plus size={14} /> {t("Add to plan")}
      </button>

      {onSport && (
        <button
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium"
          style={{ background: tagBg(SPORT_COLOR), color: tagFg(SPORT_COLOR) }}
          onClick={onSport}
        >
          <Dumbbell size={15} />
          {t("Add sport or exercise")}
          <span className="ml-auto text-[11px] font-normal opacity-80">{t("not in stats")}</span>
        </button>
      )}

      {fly === "course" && (
        <Flyout anchor={courseBtn} title={t("Course")} onClose={() => setFly(null)}>
          <div className="flex flex-col">
            {courseList.map((c) => (
              <button
                key={c.id}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${
                  c.id === courseId ? "bg-hover font-medium" : ""
                }`}
                onClick={() => pickCourse(c.id)}
              >
                <Icon value={c.icon} size={16} />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {c.id === courseId && <Check size={14} className="shrink-0 text-accent" />}
              </button>
            ))}
            {courseList.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-muted">{t("No courses yet. Add them on the Courses page.")}</p>
            )}
            <div className="my-1 border-t border-line" />
            <button
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${
                other ? "bg-hover font-medium" : ""
              }`}
              onClick={() => pickCourse(OTHER)}
            >
              <Pencil size={15} className="text-muted" />
              <span className="flex-1">{t("Something else")}</span>
              {other && <Check size={14} className="shrink-0 text-accent" />}
            </button>
          </div>
        </Flyout>
      )}

      {fly === "what" && !other && (
        <Flyout anchor={whatBtn} title={course?.name ?? t("Chapter / lesson")} onClose={() => setFly(null)}>
          <div className="mb-2 flex gap-1.5 text-xs">
            <Segmented
              options={[
                [false, t("Study")],
                [true, t("Review")],
              ]}
              value={review}
              onChange={setReview}
            />
            {what === "both" && (
              <Segmented
                options={[
                  [false, t("Chapters")],
                  [true, t("Lessons")],
                ]}
                value={pickLessons}
                onChange={setPickLessons}
              />
            )}
          </div>
          <div className="flex flex-col">
            <FlyItem
              on={target.type === "whole"}
              onClick={() => {
                setTarget({ type: "whole" });
                setFly(null);
              }}
            >
              <span className="w-[68px] shrink-0 text-center text-[11px] text-muted">{t("all")}</span>
              <span className="min-w-0 flex-1 truncate">{t("Course")}</span>
            </FlyItem>
            <FlyItem
              on={target.type === "task"}
              onClick={() => {
                setTarget({ type: "task" });
                setFly(null);
                setTimeout(() => textRef.current?.focus(), 0);
              }}
            >
              <span className="flex w-[68px] shrink-0 justify-center text-muted">
                <Pencil size={13} />
              </span>
              <span className="shrink-0">{t("Own task")}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{t("exercises, old exams…")}</span>
            </FlyItem>
            {showLessons && lessonList.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-muted">
                {t("This course has no lessons yet. Add them on its course card.")}
              </p>
            )}
            {!showLessons && chapterList.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-muted">
                {t("This course has no chapters yet. Add them on its course card.")}
              </p>
            )}
            {showLessons &&
              lessonList.map((l) => (
                <FlyItem
                  key={l.id}
                  on={target.type === "lesson" && target.id === l.id}
                  onClick={() => {
                    setTarget({ type: "lesson", id: l.id });
                    setFly(null);
                  }}
                >
                  <LessonStatusLabel status={l.status} />
                  <span className="min-w-0 flex-1 truncate">{l.title}</span>
                  {l.date && <span className="text-xs text-muted">{formatLessonDate(l.date)}</span>}
                </FlyItem>
              ))}
            {!showLessons &&
              chapterList.map((ch) => (
                <FlyItem
                  key={ch.id}
                  on={target.type === "chapter" && target.id === ch.id}
                  onClick={() => {
                    setTarget({ type: "chapter", id: ch.id });
                    setFly(null);
                  }}
                >
                  <ChapterStatusLabel status={ch.status} />
                  <span className="min-w-0 flex-1 truncate">{ch.title}</span>
                </FlyItem>
              ))}
          </div>
        </Flyout>
      )}
    </div>
  );
}

function FlyItem({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${
        on ? "bg-hover font-medium" : ""
      }`}
      onClick={onClick}
    >
      {children}
      {on && <Check size={14} className="shrink-0 text-accent" />}
    </button>
  );
}

/**
 * A panel that slides out to the right of a popover (to the left when there's no room,
 * and over it on phones, with a back arrow). Clicks inside keep the popover open.
 */
function Flyout({
  anchor,
  title,
  onClose,
  children,
  width = 290,
}: {
  anchor: React.RefObject<HTMLElement | null>;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
    over: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current;
      if (!a) return;
      const panel = (a.closest("[data-popover-panel]") as HTMLElement | null) ?? a;
      // Phones: a sheet of its own on top of the menu, big enough for a long list.
      if (window.matchMedia("(max-width: 767px)").matches) {
        const maxHeight = Math.round(window.innerHeight * 0.7);
        const top = window.innerHeight - maxHeight;
        return setPos({ left: 0, top, width: window.innerWidth, maxHeight, over: true });
      }
      const pr = panel.getBoundingClientRect();
      const ar = a.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let w = Math.min(width, vw - 16);
      let left = pr.right + 6;
      let over = false;
      if (left + w > vw - 8) {
        left = pr.left - w - 6;
        if (left < 8) {
          over = true;
          w = pr.width;
          left = pr.left;
        }
      }
      let top = over ? pr.top : ar.top - 8;
      if (vh - top - 8 < 300) top = Math.max(8, vh - 8 - 360);
      setPos({ left, top, width: w, maxHeight: over ? pr.height : vh - top - 8, over });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, width]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [anchor, onClose]);

  if (!pos) return null;
  return createPortal(
    <div
      ref={ref}
      data-keep-popover
      className="flyout-in fixed z-[61] flex flex-col rounded-lg border border-line bg-surface p-1.5 shadow-lg max-md:rounded-t-3xl max-md:rounded-b-none max-md:p-4"
      style={{
        left: pos.left,
        top: pos.top,
        width: pos.width,
        maxHeight: pos.maxHeight,
        // On phones it covers the whole menu, like a second page.
        ...(pos.over && { height: pos.maxHeight }),
      }}
    >
      <div className="mb-1.5 flex items-center gap-1 px-1">
        {pos.over && (
          <button className="icon-btn h-6 w-6" onClick={onClose} aria-label={t("Back")}>
            <ChevronLeft size={15} />
          </button>
        )}
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted">{title}</span>
        {!pos.over && (
          <button className="icon-btn h-6 w-6" onClick={onClose} aria-label={t("Close")}>
            <X size={13} />
          </button>
        )}
      </div>
      <div className="min-h-0 overflow-y-auto">{children}</div>
    </div>,
    document.body,
  );
}

/** A small two-way switch (Study | Review). */
function Segmented<T>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-1 rounded-md bg-hover p-0.5">
      {options.map(([v, label]) => (
        <button
          key={label}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex-1 rounded px-1.5 py-0.5 ${value === v ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** A planned block, opened from the planner: the full title, notes, estimate and where it sits. */
export function BlockModal({ block: b0, slots, onClose }: { block: PlanBlock; slots: string[]; onClose: () => void }) {
  const { blocks, update } = useData();
  const isPhone = useIsPhone();
  // Follow the live block so edits show right away; close if it was removed.
  const block = blocks.find((x) => x.id === b0.id);
  if (!block) return null;
  const day = new Date(block.date + "T12:00").toLocaleDateString(dateLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const ownCourseTask = block.kind !== "sport" && !!block.text && !block.chapter_id && !block.lesson_id;
  const editableTitle = (block.kind === "custom" || ownCourseTask) && !block.task_id;
  return (
    <Modal title={day} onClose={onClose} width={520}>
      {editableTitle && (
        <input
          className="input mb-3 font-medium"
          defaultValue={block.text ?? ""}
          placeholder={t("What do you need to do?")}
          onBlur={(e) => e.target.value.trim() && update("blocks", block.id, { text: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      )}
      <BlockDetail block={block} slots={slots} />
      {/* No dragging to another day on a phone: pick the day here. */}
      {isPhone && (
        <label className="mt-3 flex items-center gap-3 text-sm">
          <span className="flex-1 font-medium">{t("Day")}</span>
          <input
            type="date"
            className="input w-auto"
            value={block.date}
            onChange={(e) => e.target.value && update("blocks", block.id, { date: e.target.value })}
          />
        </label>
      )}
      {!block.done && <BlockGoal block={block} />}
      {block.kind !== "sport" && (
        <textarea
          className="input mt-3 min-h-20 resize-y text-sm"
          placeholder={t("Notes: what exactly, pages, exercises…")}
          defaultValue={block.note ?? ""}
          maxLength={1000}
          onBlur={(e) => e.target.value !== (block.note ?? "") && update("blocks", block.id, { note: e.target.value })}
        />
      )}
    </Modal>
  );
}

/**
 * "When done, it becomes": the status a chapter or lesson gets when you tick its block off. Only its current
 * status and the ones after it (keeping the current one is fine too). Nothing picked: one step further.
 */
export function GoalPicker({
  lesson,
  current,
  value,
  onChange,
}: {
  lesson: boolean;
  current: ChapterStatus | LessonStatus;
  value: PlanBlock["goal"];
  onChange: (goal: PlanBlock["goal"]) => void;
}) {
  const list: { id: ChapterStatus | LessonStatus; label: string; palette: string }[] = lesson
    ? LESSON_STATUSES
    : CHAPTER_STATUSES.map((c) => ({ ...c, palette: c.id }));
  const from = list.findIndex((x) => x.id === current);
  const options = list.slice(Math.max(0, from));
  // Without a pick it moves one step on (To do → Done for lessons), as it always did.
  const fallback = lesson
    ? current === "reviewed"
      ? current
      : NEXT_LESSON_STATUS[current as LessonStatus]
    : current === "mastered"
      ? current
      : NEXT_CHAPTER_STATUS[current as ChapterStatus];
  const picked = value && options.some((o) => o.id === value) ? value : fallback;
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted">{t("When done, it becomes")}</div>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => {
          const on = picked === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.id === fallback ? null : o.id)}
              className="rounded-md border px-2 py-0.5 text-xs font-medium"
              style={{
                background: on ? `color-mix(in srgb, var(--st-${o.palette}) 18%, transparent)` : undefined,
                color: on ? `var(--st-${o.palette}-fg)` : "var(--muted)",
                borderColor: on ? `var(--st-${o.palette})` : "var(--line)",
              }}
              title={o.id === current ? t("Stays as it is now") : undefined}
            >
              {o.label}
              {o.id === current && <span className="font-normal opacity-70"> {t("(now)")}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The block window's "When done, it becomes", for a block that isn't ticked off yet. */
function BlockGoal({ block }: { block: PlanBlock }) {
  const { chapters, lessons, update } = useData();
  if (block.task_id) return null;
  const ch = block.chapter_id ? chapters.find((c) => c.id === block.chapter_id) : undefined;
  const ls = block.lesson_id ? lessons.find((l) => l.id === block.lesson_id) : undefined;
  if (!ch && !ls) return null;
  return (
    <div className="mt-3">
      <GoalPicker
        lesson={!!ls}
        current={(ls?.status ?? ch?.status)!}
        value={block.goal ?? null}
        onChange={(goal) => update("blocks", block.id, { goal })}
      />
    </div>
  );
}
