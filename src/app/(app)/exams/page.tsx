"use client";

import { askConfirm, confirmDelete } from "@/components/Dialogs";
import { isCustomColor, tagBg, tagFg } from "@/lib/constants";
import { useState } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  Copy,
  Maximize2,
  Share2,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { DEFAULT_SLOTS, SLOT_PRESETS, addDays, autoFill, isRestDay, planDays, restWeekdays } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import type { Chapter, Course, Exam, Lesson, PlanBlock, TagColor } from "@/lib/types";
import { LessonStatusLabel } from "@/components/courses/Lessons";
import { formatLessonDate } from "@/lib/lessons";
import { ColorPicker, Field, Modal, Popover } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ChapterStatusLabel } from "@/components/courses/CourseCard";

/**
 * Prints only the study plan. "white" switches to the light theme for a clean PDF,
 * "theme" keeps your theme's colors and background.
 */
function printPlan(look: "white" | "theme") {
  const el = document.documentElement;
  const { theme, mode } = el.dataset;
  if (look === "white") {
    el.dataset.theme = "light";
    el.dataset.mode = "light";
  } else el.dataset.print = "theme";
  const restore = () => {
    el.dataset.theme = theme;
    el.dataset.mode = mode;
    delete el.dataset.print;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  // Let the theme switch paint before the print window takes its snapshot.
  setTimeout(() => window.print(), 50);
}

function ExportButton() {
  const [open, setOpen] = useState(false);
  const pick = (look: "white" | "theme") => {
    setOpen(false);
    printPlan(look);
  };
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} title="Save the study plan as a PDF">
        <Printer size={14} /> Export PDF
      </button>
      {open && (
        <Modal title="Export the study plan" onClose={() => setOpen(false)} width={420}>
          <p className="mb-4 text-sm text-muted">
            Only the calendar goes in the PDF. In the print window, pick &quot;Save as PDF&quot; and landscape works
            best.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="card flex flex-col items-center gap-2 p-4 hover:border-accent"
              onClick={() => pick("white")}
            >
              <span className="h-12 w-full rounded-md border border-line bg-white" />
              <span className="text-sm font-medium">White</span>
              <span className="text-xs text-muted">Best for printing</span>
            </button>
            <button
              className="card flex flex-col items-center gap-2 p-4 hover:border-accent"
              onClick={() => pick("theme")}
            >
              <span className="h-12 w-full rounded-md border border-line bg-bg" />
              <span className="text-sm font-medium">My theme</span>
              <span className="text-xs text-muted">Your colors, as on screen</span>
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

const longDate = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

export default function ExamsPage() {
  const { exams, blocks, chapters, lessons, courses, profile, insert, update, remove } = useData();
  const slots = profile?.plan_slots?.length ? profile.plan_slots : DEFAULT_SLOTS;
  const from = profile?.plan_from || todayISO();
  const days = planDays(from, exams);
  const [editing, setEditing] = useState<Exam | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over) return;
    const [, date, slot] = String(e.over.id).split("|");
    const b = blocks.find((x) => x.id === e.active.id);
    if (b && (b.date !== date || Math.min(b.slot, slots.length - 1) !== Number(slot)))
      update("blocks", b.id, { date, slot: Number(slot) });
  };

  const runAutoFill = () => {
    const { add, notPlaced } = autoFill({
      exams,
      chapters,
      lessons,
      what: profile?.plan_what ?? "chapters",
      blocks,
      days: days.filter((d) => !isRestDay(d, profile)),
      slots: slots.length,
      reviewDay: profile?.plan_review_day !== false,
    });
    add.forEach((b) => insert("blocks", b));
    const parts = [
      add.length
        ? `Planned ${add.length} blocks.`
        : "Nothing new to plan: every free spot is used or every chapter is planned.",
    ];
    for (const n of notPlaced)
      parts.push(`${n.count} ${n.count === 1 ? "chapter" : "chapters"} didn't fit before ${examName(n.exam)}.`);
    setMsg(parts.join(" "));
  };

  const examName = (e: Exam) => e.title || courses.find((c) => c.id === e.course_id)?.name || "the exam";

  const upcoming = exams.filter((e) => e.date >= todayISO());
  const past = exams.filter((e) => e.date < todayISO());

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <h1 className="page-title text-3xl font-bold">Exams</h1>
        <div className="ml-auto flex flex-wrap gap-2 print:hidden">
          <button className="btn btn-primary" onClick={() => setEditing("new")}>
            <Plus size={14} /> Add exam
          </button>
          <button
            className="btn"
            onClick={runAutoFill}
            disabled={!exams.length}
            title="Fill empty spots with the chapters you still need to study"
          >
            <Sparkles size={14} /> Auto-fill
          </button>
          <PlanSettings />
          <ShareExams />
          <ExportButton />
        </div>
      </div>

      {/* Exams */}
      <section className="mb-8 print:hidden">
        {exams.length === 0 ? (
          <button
            onClick={() => setEditing("new")}
            className="card flex w-full flex-col items-center gap-1 p-8 text-center text-muted print:hidden"
          >
            <CalendarClock size={22} />
            <span className="font-medium text-text">Add your first exam</span>
            <span className="text-sm">
              Then plan which chapters you&apos;ll study on which day, or press Auto-fill.
            </span>
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[...upcoming, ...past].map((e) => (
              <ExamCard key={e.id} exam={e} onEdit={() => setEditing(e)} />
            ))}
          </div>
        )}
      </section>

      {msg && (
        <div className="mb-4 flex items-center justify-between rounded-md bg-hover px-4 py-2 text-sm print:hidden">
          <span>{msg}</span>
          <button className="icon-btn" onClick={() => setMsg(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Planner */}
      <section>
        <div className="mb-2 flex items-center gap-2">
          <h2 className="font-semibold">Study plan</h2>
          <span className="text-sm text-muted">
            {longDate(days[0])} – {longDate(days[days.length - 1])}
          </span>
          {blocks.length > 0 && (
            <button
              className="ml-auto text-sm text-muted hover:text-text print:hidden"
              onClick={async () => {
                const old = blocks.filter((b) => b.date < from);
                if (old.length) {
                  if (await askConfirm(`Remove ${old.length} blocks from before ${longDate(from)}?`, { ok: "Remove" }))
                    old.forEach((b) => remove("blocks", b.id));
                } else if (
                  await askConfirm("Clear the whole study plan?", {
                    body: "Your exams stay.",
                    ok: "Clear plan",
                    danger: true,
                  })
                )
                  blocks.forEach((b) => remove("blocks", b.id));
              }}
            >
              {blocks.some((b) => b.date < from) ? "Remove old blocks" : "Clear plan"}
            </button>
          )}
        </div>
        <p className="mb-3 text-sm text-muted print:hidden">
          Click + to plan a chapter, a review or anything else, and drag blocks to another day. Click a day&apos;s
          number (or the expand icon next to it) to open the whole day. Ticking off a block moves its chapter one status
          forward.
        </p>
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <CalendarGrid days={days} from={from} slots={slots} onOpen={setOpenDay} />
        </DndContext>
      </section>

      {openDay && <DayModal date={openDay} slots={slots} onDate={setOpenDay} onClose={() => setOpenDay(null)} />}
      {editing && <ExamModal exam={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------

function ExamCard({ exam, onEdit }: { exam: Exam; onEdit: () => void }) {
  const { courses, chapters, remove } = useData();
  const course = courses.find((c) => c.id === exam.course_id);
  const list = chapters.filter((c) => c.course_id === exam.course_id);
  const done = list.filter((c) => c.status === "ready" || c.status === "mastered").length;
  const left = daysUntil(exam.date);
  const isPast = left < 0;
  return (
    <div className={`card group relative p-4 ${isPast ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-2">
        {course && <Icon value={course.icon} size={18} />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{exam.title || course?.name || "Exam"}</div>
          <div className="text-sm text-muted">
            {longDate(exam.date)}
            {exam.time && ` · ${exam.time}`}
          </div>
          {exam.location && (
            <div className="flex items-center gap-1 truncate text-xs text-muted">
              <MapPin size={11} /> {exam.location}
            </div>
          )}
        </div>
        <span
          className="shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums"
          style={{
            background: left <= 3 && !isPast ? "var(--st-todo-bg)" : "var(--hover)",
            color: left <= 3 && !isPast ? "var(--st-todo-fg)" : "var(--muted)",
          }}
        >
          {isPast ? "done" : left === 0 ? "today" : left === 1 ? "tomorrow" : `${left} days`}
        </span>
      </div>
      {list.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Ready or mastered</span>
            <span className="tabular-nums">
              {done}/{list.length}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-hover">
            <div
              className="h-full rounded-full bg-[var(--st-ready)]"
              style={{ width: `${(done / list.length) * 100}%` }}
            />
          </div>
        </div>
      )}
      <div className="absolute right-2 top-2 hidden gap-0.5 rounded-md border border-line bg-surface p-0.5 shadow-sm group-hover:flex print:hidden">
        <button className="icon-btn" title="Edit" onClick={onEdit}>
          <Pencil size={13} />
        </button>
        <button
          className="icon-btn"
          title="Delete"
          onClick={() =>
            confirmDelete("this exam", "Your study plan stays.").then((ok) => ok && remove("exams", exam.id))
          }
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

function ExamModal({ exam, onClose }: { exam: Exam | null; onClose: () => void }) {
  const { courses, years, insert, update } = useData();
  const [courseId, setCourseId] = useState(exam?.course_id ?? courses[0]?.id ?? "");
  const [title, setTitle] = useState(exam?.title ?? "");
  const [date, setDate] = useState(exam?.date ?? addDays(todayISO(), 14));
  const [time, setTime] = useState(exam?.time ?? "08:30");
  const [location, setLocation] = useState(exam?.location ?? "");

  const save = () => {
    if (!date || (!courseId && !title.trim())) return;
    const row = {
      course_id: courseId || null,
      title: title.trim() || undefined,
      date,
      time,
      location: location.trim() || undefined,
    };
    if (exam) update("exams", exam.id, row);
    else insert("exams", row);
    onClose();
  };

  return (
    <Modal title={exam ? "Edit exam" : "Add exam"} onClose={onClose} width={420}>
      <Field label="Course">
        <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">Other (type a name below)</option>
          {years.map((y) => (
            <optgroup key={y.id} label={y.name}>
              {courses
                .filter((c) => c.year_id === y.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label={courseId ? "Name (optional, e.g. Partial exam or Oral)" : "Name"}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Exam" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date">
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Time">
          <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="Room (optional)">
        <input
          className="input"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="e.g. Aula A"
        />
      </Field>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save}>
          {exam ? "Save" : "Add exam"}
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Planner settings: parts of the day, first day, weekends
// ---------------------------------------------------------------------

function PlanSettings() {
  const { profile, setProfile } = useData();
  const slots = profile?.plan_slots?.length ? profile.plan_slots : DEFAULT_SLOTS;
  const setSlots = (next: string[]) => setProfile({ plan_slots: next });
  return (
    <Popover
      width={320}
      align="right"
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle}>
          <Settings2 size={14} /> Plan settings
        </button>
      )}
    >
      {() => (
        <div className="p-2">
          <div className="mb-1 text-xs font-medium text-muted">Split each day into</div>
          <div className="mb-3 flex flex-col gap-1">
            {SLOT_PRESETS.map((p) => {
              const active = p.slots.join() === slots.join();
              return (
                <button
                  key={p.label}
                  onClick={() => setSlots(p.slots)}
                  className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-sm ${active ? "border-accent bg-hover" : "border-line"}`}
                >
                  {p.label}
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>
          <div className="mb-1 text-xs font-medium text-muted">Or name them yourself (up to 4)</div>
          <div className="mb-3 flex flex-col gap-1">
            {slots.map((s, i) => (
              <div key={i} className="flex gap-1">
                <input
                  className="input py-1 text-sm"
                  defaultValue={s}
                  onBlur={(e) => {
                    const v = e.target.value.trim() || s;
                    if (v !== s) setSlots(slots.map((x, j) => (j === i ? v : x)));
                  }}
                />
                {slots.length > 1 && (
                  <button
                    className="icon-btn"
                    title="Remove (its blocks move to the last part)"
                    onClick={() => setSlots(slots.filter((_, j) => j !== i))}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            {slots.length < 4 && (
              <button className="btn justify-center py-1 text-sm" onClick={() => setSlots([...slots, "Night"])}>
                <Plus size={13} /> Add a part
              </button>
            )}
          </div>
          <Field label="Plan starts on">
            <input
              type="date"
              className="input py-1 text-sm"
              value={profile?.plan_from || todayISO()}
              onChange={(e) => setProfile({ plan_from: e.target.value || null })}
            />
          </Field>
          <div className="mb-1 text-xs font-medium text-muted">Rest days (no studying, Auto-fill skips them)</div>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
              const rest = restWeekdays(profile);
              const on = rest.includes(wd);
              return (
                <button
                  key={wd}
                  onClick={() => setProfile({ plan_rest_days: on ? rest.filter((x) => x !== wd) : [...rest, wd] })}
                  className={`h-8 flex-1 rounded-md border text-xs ${on ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
                  aria-pressed={on}
                >
                  {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][wd]}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-muted">Block out a single day from its day view.</p>

          <div className="mt-4 mb-1 text-xs font-medium text-muted">Look</div>
          <div className="mb-1 text-sm">Exam day color</div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProfile({ plan_exam_color: null })}
              title="Theme color"
              className={`h-6 rounded-full border-2 px-2 text-xs ${
                !profile?.plan_exam_color ? "border-accent" : "border-transparent"
              } bg-accent text-accent-fg`}
            >
              Theme
            </button>
            <ColorPicker
              round
              value={profile?.plan_exam_color ?? ("" as TagColor)}
              onChange={(c) => setProfile({ plan_exam_color: c })}
            />
          </div>
          <PlanToggle label="Exam days: colored background" k="plan_exam_fill" />
          <PlanToggle label="Exam days: colored border" k="plan_exam_border" />
          <PlanToggle label="Fade blocks you ticked off" k="plan_dim_done" />
          <PlanToggle
            label="Hide Saturday and Sunday"
            k="plan_hide_weekends"
            def={false}
            hint="Unless something is planned then"
          />

          <div className="mt-4 mb-1 text-xs font-medium text-muted">What can I plan?</div>
          <div className="mb-1 grid grid-cols-3 gap-1">
            {(
              [
                ["chapters", "Chapters"],
                ["lessons", "Lessons"],
                ["both", "Both"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setProfile({ plan_what: id })}
                className={`h-8 rounded-md border text-xs ${
                  (profile?.plan_what ?? "chapters") === id
                    ? "border-accent bg-hover font-semibold"
                    : "border-line text-muted"
                }`}
                aria-pressed={(profile?.plan_what ?? "chapters") === id}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">
            {profile?.plan_what === "both"
              ? "Plan either by hand. Auto-fill and the panic meter use chapters, or lessons for a course without chapters."
              : profile?.plan_what === "lessons"
                ? "You plan lessons. Ticking one off moves it to Done, then Reviewed."
                : "You plan chapters. Ticking one off moves its chapter one status forward."}
          </p>

          <div className="mt-4 mb-1 text-xs font-medium text-muted">Auto-fill</div>
          <PlanToggle label="Keep the day before an exam for reviewing" k="plan_review_day" />
        </div>
      )}
    </Popover>
  );
}

type PlanFlag = "plan_exam_fill" | "plan_exam_border" | "plan_dim_done" | "plan_hide_weekends" | "plan_review_day";
function PlanToggle({ label, k, def = true, hint }: { label: string; k: PlanFlag; def?: boolean; hint?: string }) {
  const { profile, setProfile } = useData();
  const on = profile?.[k] ?? def;
  return (
    <label className="flex cursor-pointer items-start gap-2 py-1 text-sm">
      <input type="checkbox" className="mt-0.5" checked={on} onChange={(e) => setProfile({ [k]: e.target.checked })} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

// ---------------------------------------------------------------------
// The planner grid
// ---------------------------------------------------------------------

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The exam's course icon, drawn in one color so it reads on the exam label. */
function ExamIcon({ courseId, size, color }: { courseId: string | null; size: number; color: string }) {
  const { courses } = useData();
  const c = courses.find((x) => x.id === courseId);
  return (
    <span className="inline-flex shrink-0 items-center justify-center" style={{ width: size + 2, height: size + 2 }}>
      {c ? <Icon value={c.icon} size={size} color={color} /> : <CalendarClock size={size} style={{ color }} />}
    </span>
  );
}

/** Colors for exam days: the theme accent unless you picked one in Plan settings. */
function examColors(c: TagColor | null | undefined) {
  const solid = !c ? "var(--accent)" : isCustomColor(c) ? c : tagFg(c);
  return {
    solid,
    on: c ? "#fff" : "var(--accent-fg)",
    soft: `color-mix(in srgb, ${solid} 14%, var(--surface))`,
    text: `color-mix(in srgb, ${solid} 75%, var(--text))`,
  };
}

function mondayOf(iso: string) {
  const dow = (new Date(iso + "T12:00").getDay() + 6) % 7;
  return addDays(iso, -dow);
}

/** One row per week, Monday first. */
function CalendarGrid({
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
  const { exams, blocks } = useData();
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

function DayCell({
  date,
  slots,
  active,
  firstOfRow,
  onOpen,
}: {
  date: string;
  slots: string[];
  active: boolean;
  firstOfRow: boolean;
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
      className={`relative flex min-h-32 flex-col border-b border-line break-inside-avoid ${firstOfRow ? "" : "border-l"} ${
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
      <div className="flex flex-auto flex-col gap-px p-1">
        {slots.map((name, s) => (
          <SlotArea key={s} date={date} slot={s} slots={slots.length} name={slots.length > 1 ? name : null} />
        ))}
      </div>
    </div>
  );
}

function SlotArea({ date, slot, slots, name }: { date: string; slot: number; slots: number; name: string | null }) {
  const { blocks } = useData();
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

function DayModal({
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
  const { exams, blocks, courses, profile, setProfile } = useData();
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

function BlockDetail({ block, slots }: { block: PlanBlock; slots: string[] }) {
  const { courses, chapters, lessons, exams, update, remove, toggleBlockDone } = useData();
  const course = courses.find((c) => c.id === block.course_id);
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const exam = exams.find((e) => e.course_id === block.course_id && e.date >= block.date);
  const color = course?.color ?? "gray";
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
        <div className={`font-medium ${block.done ? "text-muted line-through" : ""}`}>
          {blockLabel(block, course, chapter, lesson)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="tag" style={{ background: tagBg(color), color: tagFg(color) }}>
            {block.kind === "review" ? (
              <>
                <RotateCcw size={11} /> Review
              </>
            ) : block.kind === "study" ? (
              "Study"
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
      </div>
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

function celebrate(status: string | null, el: HTMLElement) {
  if (status !== "ready" && status !== "mastered") return;
  const r = el.getBoundingClientRect();
  confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, status === "mastered" ? "big" : "small");
}

function blockLabel(b: PlanBlock, course: Course | undefined, chapter: Chapter | undefined, lesson?: Lesson) {
  if (b.kind === "custom") return b.text || "Something else";
  if (chapter) return chapter.title;
  if (lesson) return lesson.title;
  return course ? "Whole course" : "Chapter";
}

function BlockChip({ block, compact = false }: { block: PlanBlock; compact?: boolean }) {
  const { courses, chapters, lessons, remove, toggleBlockDone, profile } = useData();
  const course = courses.find((c) => c.id === block.course_id);
  const fade = block.done && profile?.plan_dim_done !== false;
  const chapter = chapters.find((c) => c.id === block.chapter_id);
  const lesson = lessons.find((l) => l.id === block.lesson_id);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: block.id });
  const color = course?.color ?? "gray";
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
      className={`group/chip relative flex cursor-grab touch-none items-start gap-1.5 rounded-md px-1.5 py-1 text-xs shadow-sm active:cursor-grabbing print:shadow-none ${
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
        title={`${block.kind === "review" ? "Review: " : ""}${blockLabel(block, course, chapter, lesson)}${course ? " · " + course.name : ""}`}
      >
        <div className={`font-medium ${compact ? "truncate" : ""}`}>
          {block.kind === "review" && <RotateCcw size={10} className="mr-0.5 inline align-[-1px]" />}
          {block.kind === "review" ? "Review: " : ""}
          {blockLabel(block, course, chapter, lesson)}
        </div>
        {course && block.kind !== "custom" && !compact && <div className="truncate opacity-75">{course.name}</div>}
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

function AddBlock({ date, slot, labeled = false }: { date: string; slot: number; labeled?: boolean }) {
  const { exams, courses, chapters, lessons, insert, profile } = useData();
  const what = profile?.plan_what ?? "chapters";
  const [pickLessons, setPickLessons] = useState(what === "lessons");
  // Suggest the course of the next exam after this day.
  const nextExam = exams.find((e) => e.date >= date && e.course_id);
  const [courseId, setCourseId] = useState<string>(nextExam?.course_id ?? courses[0]?.id ?? "");
  const [review, setReview] = useState(false);
  const [text, setText] = useState("");
  const examCourseIds = [...new Set(exams.map((e) => e.course_id).filter(Boolean))] as string[];
  const courseList = [
    ...courses.filter((c) => examCourseIds.includes(c.id)),
    ...courses.filter((c) => !examCourseIds.includes(c.id)),
  ];
  const list = chapters.filter((c) => c.course_id === courseId);
  const lessonList = lessons.filter((l) => l.course_id === courseId);
  const showLessons = what === "lessons" || (what === "both" && pickLessons);
  const add = (b: Partial<PlanBlock>, close: () => void) => {
    insert("blocks", { date, slot, done: false, course_id: null, chapter_id: null, ...b });
    close();
  };

  return (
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
        </div>
      )}
    </Popover>
  );
}

// ---------------------------------------------------------------------
// Sharing exam days (never the study plan)
// ---------------------------------------------------------------------

function ShareExams() {
  const { exams, courses, profile, setProfile, shareExams, importSharedExams } = useData();
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upcoming = exams.filter((e) => e.date >= todayISO());

  const asText = () =>
    upcoming
      .map((e) => {
        const name = e.title || courses.find((c) => c.id === e.course_id)?.name || "Exam";
        return `${longDate(e.date)}${e.time ? " " + e.time : ""}: ${name}${e.location ? " (" + e.location + ")" : ""}`;
      })
      .join("\n");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  return (
    <Popover
      width={340}
      align="right"
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle}>
          <Share2 size={14} /> Share
        </button>
      )}
    >
      {() => (
        <div className="p-2 text-sm">
          <p className="mb-3 text-xs text-muted">Only your exam days are shared, never your study plan.</p>
          <label className="mb-3 flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={!!profile?.share_exams}
              onChange={(e) => setProfile({ share_exams: e.target.checked })}
            />
            <span>
              Show my exam dates to friends
              <span className="block text-xs text-muted">
                On their Social tab{profile?.share_profile ? "" : " (turn on sharing in Social first)"}.
              </span>
            </span>
          </label>
          <div className="mb-3 flex gap-1">
            <button
              className="btn flex-1 justify-center"
              disabled={busy || !upcoming.length}
              onClick={() => run(async () => setCode(await shareExams()))}
            >
              <Share2 size={13} /> Get a share code
            </button>
            <button
              className="btn flex-1 justify-center"
              disabled={!upcoming.length}
              onClick={() => {
                navigator.clipboard.writeText(asText());
                setMsg("Copied. Paste it in a chat.");
              }}
            >
              <Copy size={13} /> Copy as text
            </button>
          </div>
          {code && (
            <div className="mb-3 rounded-md bg-hover p-2 text-center">
              <div className="text-xs text-muted">Give this code to a classmate:</div>
              <div className="font-mono text-lg font-semibold tracking-widest">{code}</div>
            </div>
          )}
          <div className="border-t border-line pt-3">
            <div className="mb-1 text-xs font-medium text-muted">Got a code? Add those exams</div>
            <div className="flex gap-1">
              <input
                className="input font-mono uppercase"
                placeholder="ABC123"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                className="btn"
                disabled={busy || !input.trim()}
                onClick={() =>
                  run(async () => {
                    const n = await importSharedExams(input);
                    setMsg(n ? `Added ${n} ${n === 1 ? "exam" : "exams"}.` : "You already have all of these exams.");
                    setInput("");
                  })
                }
              >
                Add
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">Exams are linked to your course with the same name.</p>
          </div>
          {msg && <p className="mt-2 text-sm">{msg}</p>}
        </div>
      )}
    </Popover>
  );
}
