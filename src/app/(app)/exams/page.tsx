"use client";

import { clickHashTarget, useHashOpen } from "@/lib/useHashOpen";
import { useDragSensors } from "@/components/dragSensors";
import { useHint } from "@/lib/useHint";
import { askConfirm, confirmDelete } from "@/components/Dialogs";
import { useState } from "react";
import { DndContext, type DragEndEvent } from "@dnd-kit/core";
import {
  CalendarClock,
  ChevronRight,
  Copy,
  Share2,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, autoFill, isRestDay, planDays, restWeekdays, slotsFor, studyItems } from "@/lib/plan";
import { formatMinutes } from "@/lib/stats";
import { isSharing, isSharingExams, type Exam, type TagColor } from "@/lib/types";
import { ColorPicker, Field, Help, Modal, Popover, SettingTitle } from "@/components/ui";
import { SlotEditor } from "@/components/planner/SlotEditor";
import { Icon } from "@/components/Icon";
import { MobileExams } from "@/components/mobile/Exams";
import { useIsPhone } from "@/lib/useIsPhone";
import { CalDensitySwitch, CalendarGrid, DayModal, isWeekBlock, useCalDensity } from "@/components/planner/PlanGrid";
import { dateLocale, t } from "@/lib/i18n";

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
      <button className="btn" onClick={() => setOpen(true)} title={t("Save the study plan as a PDF")}>
        <Printer size={14} /> <span className="hidden sm:inline">{t("Export PDF")}</span>
      </button>
      {open && (
        <Modal title={t("Export the study plan")} onClose={() => setOpen(false)} width={420}>
          <p className="mb-4 text-sm text-muted">
            {t('Only the calendar goes in the PDF. In the print window, pick "Save as PDF" and landscape works best.')}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="card flex flex-col items-center gap-2 p-4 hover:border-accent"
              onClick={() => pick("white")}
            >
              <span className="h-12 w-full rounded-md border border-line bg-white" />
              <span className="text-sm font-medium">{t("White")}</span>
              <span className="text-xs text-muted">{t("Best for printing")}</span>
            </button>
            <button
              className="card flex flex-col items-center gap-2 p-4 hover:border-accent"
              onClick={() => pick("theme")}
            >
              <span className="h-12 w-full rounded-md border border-line bg-bg" />
              <span className="text-sm font-medium">{t("My theme")}</span>
              <span className="text-xs text-muted">{t("Your colors, as on screen")}</span>
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

const longDate = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" });

export default function ExamsPage() {
  const isPhone = useIsPhone();
  const { exams, blocks: allBlocks, chapters, lessons, courses, profile, insert, update, remove } = useData();
  const [density] = useCalDensity("exam");
  const blocks = allBlocks.filter((b) => !isWeekBlock(b));
  const slots = slotsFor(profile);
  const from = profile?.plan_from || todayISO();
  const days = planDays(from, exams);
  const [editing, setEditing] = useState<Exam | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  useHashOpen("add-exam", () => setEditing("new"));
  const [hint, dismissHint] = useHint("exams-plan");
  const sensors = useDragSensors(5);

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
        ? t("Planned {length} blocks.", { length: add.length })
        : t("Nothing new to plan: every free spot is used or every chapter is planned."),
    ];
    for (const n of notPlaced)
      parts.push(
        t("{count} {v} didn't fit before {examName}.", {
          count: n.count,
          v: n.count === 1 ? t("chapter") : t("chapters"),
          examName: examName(n.exam),
        }),
      );
    setMsg(parts.join(" "));
  };

  const examName = (e: Exam) => e.title || courses.find((c) => c.id === e.course_id)?.name || t("the exam");

  const upcoming = exams.filter((e) => e.date >= todayISO());
  const past = exams.filter((e) => e.date < todayISO());

  const clearPlan = async () => {
    const old = blocks.filter((b) => b.date < from);
    if (old.length) {
      if (
        await askConfirm(
          t("Remove {length} blocks from before {longDate}?", {
            length: old.length,
            longDate: longDate(from),
          }),
          { ok: t("Remove") },
        )
      )
        old.forEach((b) => remove("blocks", b.id));
    } else if (
      await askConfirm(t("Clear the whole study plan?"), {
        body: t("Your exams stay."),
        ok: t("Clear plan"),
        danger: true,
      })
    )
      blocks.forEach((b) => remove("blocks", b.id));
  };

  if (isPhone)
    return (
      <>
        <MobileExams
          onEdit={setEditing}
          onAutoFill={runAutoFill}
          onClear={clearPlan}
          settings={<PlanSettings />}
          share={<ShareExams />}
          msg={msg}
          onDismiss={() => setMsg(null)}
        />
        {editing && <ExamModal exam={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </>
    );
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <h1 className="page-title text-3xl font-bold">{t("Exams")}</h1>
        <div className="ml-auto flex flex-wrap gap-2 print:hidden">
          <button className="btn btn-primary" onClick={() => setEditing("new")} data-hash-open="add-exam">
            <Plus size={14} /> <span className="sm:hidden">{t("Add")}</span>
            <span className="hidden sm:inline">{t("Add exam")}</span>
          </button>
          <button
            className="btn"
            onClick={runAutoFill}
            disabled={!exams.length}
            title={t("Fill empty spots with the chapters you still need to study")}
          >
            <Sparkles size={14} /> {t("Auto-fill")}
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
            <span className="font-medium text-text">{t("Add your first exam")}</span>
            <span className="text-sm">
              {t("Then plan which chapters you'll study on which day, or press Auto-fill.")}
            </span>
          </button>
        ) : (
          <>
            {upcoming.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
                {upcoming.map((e) => (
                  <ExamCard key={e.id} exam={e} onEdit={() => setEditing(e)} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">{t("No upcoming exams. Well done!")}</p>
            )}
            {/* Exams that are over fold away, so the ones still coming stay on top. */}
            {past.length > 0 && (
              <div className="mt-3">
                <button
                  className="flex items-center gap-1 text-sm text-muted hover:text-text"
                  onClick={() => setShowPast(!showPast)}
                  aria-expanded={showPast}
                >
                  <ChevronRight size={14} className={`transition-transform ${showPast ? "rotate-90" : ""}`} />
                  {t("Past exams ({length})", { length: past.length })}
                </button>
                {showPast && (
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
                    {[...past].reverse().map((e) => (
                      <ExamCard key={e.id} exam={e} onEdit={() => setEditing(e)} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {msg && (
        <div className="mb-4 flex items-center justify-between rounded-md bg-hover px-4 py-2 text-sm print:hidden">
          <span>{msg}</span>
          <button className="icon-btn" onClick={() => setMsg(null)} aria-label={t("Dismiss")}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Planner */}
      <section>
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="whitespace-nowrap font-semibold">{t("Study plan")}</h2>
          <span className="text-sm text-muted">
            {longDate(days[0])} – {longDate(days[days.length - 1])}
          </span>
          <CalDensitySwitch kind="exam" className="ml-auto" />
          {blocks.length > 0 && (
            <button className="whitespace-nowrap text-sm text-muted hover:text-text print:hidden" onClick={clearPlan}>
              {blocks.some((b) => b.date < from) ? t("Remove old blocks") : t("Clear plan")}
            </button>
          )}
        </div>
        {hint && (
          <div className="mb-3 flex items-start gap-2 rounded-md bg-hover px-3 py-2 text-sm text-muted print:hidden">
            <span className="flex-1">
              <span className="pointer-fine">{t("Click")}</span>
              <span className="pointer-coarse">{t("Tap")}</span>{" "}
              {t(
                "+ to plan a chapter, a review or anything else, and drag blocks to another day. Open a day's number to see the whole day. Ticking off a block moves its chapter one status forward.",
              )}
            </span>
            <button className="shrink-0 text-xs font-medium text-text hover:underline" onClick={dismissHint}>
              {t("Got it")}
            </button>
          </div>
        )}
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <CalendarGrid days={days} from={from} slots={slots} onOpen={setOpenDay} density={density} />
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
  const { courses, chapters, lessons, blocks, sessions, profile, remove, today } = useData();
  const course = courses.find((c) => c.id === exam.course_id);
  // Chapters or lessons, depending on Plan settings > "What can I plan?".
  const list = exam.course_id ? studyItems(exam.course_id, profile?.plan_what ?? "chapters", chapters, lessons) : [];
  const done = list.filter((x) => x.need !== "study").length;
  const unit = list.some((x) => x.lesson_id) ? "lessons" : "chapters";
  const left = daysUntil(exam.date);
  const isPast = left < 0;
  // What's still planned for this course before the exam, and how much you studied it in the last 30 days.
  const planned = exam.course_id
    ? blocks.filter(
        (b) => !isWeekBlock(b) && b.course_id === exam.course_id && !b.done && b.date >= today && b.date <= exam.date,
      ).length
    : 0;
  const since = addDays(today, -30);
  const studied = exam.course_id
    ? sessions.filter((x) => x.course_id === exam.course_id && x.date >= since).reduce((a, x) => a + x.minutes, 0)
    : 0;
  return (
    // On phones the edit and delete buttons show when you tap the card, instead of covering the days left.
    <div tabIndex={-1} className={`tap-reveal card group relative p-4 outline-none ${isPast ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-2">
        {course && <Icon value={course.icon} size={18} />}
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 font-semibold" title={exam.title || course?.name || t("Exam")}>
            {exam.title || course?.name || t("Exam")}
          </div>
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
          {isPast ? t("done") : left === 0 ? t("today") : left === 1 ? t("tomorrow") : t("{left} days", { left: left })}
        </span>
      </div>
      {list.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>{unit === "lessons" ? t("Lessons done") : t("Ready or mastered")}</span>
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
      {!isPast && exam.course_id && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
          <span
            title={t("Blocks in your study plan between today and the exam that you haven't ticked off")}
            className={
              !planned && done < list.length && left <= 21 ? "font-medium text-[var(--st-todo-fg)]" : undefined
            }
          >
            {planned
              ? planned === 1
                ? t("1 block planned")
                : t("{planned} blocks planned", { planned: planned })
              : done < list.length || !list.length
                ? t("Nothing planned yet")
                : t("All ready")}
          </span>
          {studied > 0 && (
            <span title={t("Focus time on this course in the last 30 days")}>
              {t("{formatMinutes} studied", { formatMinutes: formatMinutes(studied) })}
            </span>
          )}
        </div>
      )}
      <div className="absolute right-2 top-2 hidden gap-0.5 rounded-md border border-line bg-surface p-0.5 shadow-sm group-hover:flex print:hidden">
        <button className="icon-btn" title={t("Edit")} onClick={onEdit}>
          <Pencil size={13} />
        </button>
        <button
          className="icon-btn"
          title={t("Delete")}
          onClick={() =>
            confirmDelete(t("this exam"), t("Your study plan stays.")).then((ok) => ok && remove("exams", exam.id))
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
    <Modal title={exam ? t("Edit exam") : t("Add exam")} onClose={onClose} width={420}>
      <Field label={t("Course")}>
        <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">{t("Other (type a name below)")}</option>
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
      <Field label={courseId ? t("Name (optional, e.g. Partial exam or Oral)") : t("Name")}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Exam")} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("Date")}>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("Time")}>
          <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label={t("Room (optional)")}>
        <input
          className="input"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder={t("e.g. Aula A")}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button className="btn btn-primary" onClick={save}>
          {exam ? t("Save") : t("Add exam")}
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
  useHashOpen("plan-settings", () => clickHashTarget("plan-settings"));
  const slots = slotsFor(profile);
  const setSlots = (next: string[]) => setProfile({ plan_slots: next });
  return (
    <Popover
      width={320}
      align="right"
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle} data-hash-open="plan-settings" title={t("Plan settings")}>
          <Settings2 size={14} /> {t("Plan settings")}
        </button>
      )}
    >
      {() => (
        <div className="p-2">
          <div className="mb-3">
            <SlotEditor slots={slots} onChange={setSlots} />
          </div>
          <SettingTitle help={t("The first day shown in your plan. Auto-fill starts planning from here.")}>
            {t("Plan starts on")}
          </SettingTitle>
          <div className="mb-3">
            <input
              type="date"
              className="input py-1 text-sm"
              value={profile?.plan_from || todayISO()}
              onChange={(e) => setProfile({ plan_from: e.target.value || null })}
            />
          </div>
          <SettingTitle
            help={t("Days of the week you don't study. Auto-fill skips them.")}
            more={t("To block out a single day, like a birthday, open that day in the plan and mark it as a rest day.")}
          >
            {t("Rest days")}
          </SettingTitle>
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
                  {[t("Su"), t("Mo"), t("Tu"), t("We"), t("Th"), t("Fr"), t("Sa")][wd]}
                </button>
              );
            })}
          </div>

          <div className="mt-4 mb-2 border-t border-line pt-3 text-xs font-semibold tracking-wide text-muted uppercase">
            {t("Look")}
          </div>
          <SettingTitle
            className="mb-1 text-sm"
            help={t("The color that marks exam days in your plan.")}
            more={t("Theme uses your theme's accent color, so it changes when you switch themes.")}
          >
            {t("Exam day color")}
          </SettingTitle>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProfile({ plan_exam_color: null })}
              title={t("Theme color")}
              className={`h-6 rounded-full border-2 px-2 text-xs ${
                !profile?.plan_exam_color ? "border-accent" : "border-transparent"
              } bg-accent text-accent-fg`}
            >
              {t("Theme")}
            </button>
            <ColorPicker
              round
              value={profile?.plan_exam_color ?? ("" as TagColor)}
              onChange={(c) => setProfile({ plan_exam_color: c })}
            />
          </div>
          <PlanToggle label={t("Exam days: colored background")} k="plan_exam_fill" />
          <PlanToggle label={t("Exam days: colored border")} k="plan_exam_border" />
          <PlanToggle label={t("Fade blocks you ticked off")} k="plan_dim_done" />
          <PlanToggle
            label={t("Hide Saturday and Sunday")}
            k="plan_hide_weekends"
            def={false}
            hint={t("A weekend day still shows when something is planned on it.")}
          />

          <div className="mt-4 mb-2 border-t border-line pt-3 text-xs font-semibold tracking-wide text-muted uppercase">
            {t("Planning")}
          </div>
          <SettingTitle
            help={t("What you drag into your study plan.")}
            more={
              <>
                <b>{t("Chapters:")}</b> {t("ticking one off moves its chapter one status forward.")}
                <br />
                <b>{t("Lessons:")}</b> {t("ticking one off moves it to Done, then Reviewed.")}
                <br />
                <b>{t("Both:")}</b>{" "}
                {t(
                  "plan either by hand. Auto-fill and the panic meter use chapters, or lessons for a course without chapters.",
                )}
              </>
            }
          >
            {t("What can I plan?")}
          </SettingTitle>
          <div className="mb-1 grid grid-cols-3 gap-1">
            {(
              [
                ["chapters", t("Chapters")],
                ["lessons", t("Lessons")],
                ["both", t("Both")],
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

          <PlanToggle
            label={t("Auto-fill: keep a review day")}
            k="plan_review_day"
            hint={t("Auto-fill leaves the day before each exam free, so you can go over everything once more.")}
          />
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
    <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => setProfile({ [k]: e.target.checked })} />
      <span>{label}</span>
      {hint && <Help>{hint}</Help>}
    </label>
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
      setMsg(e instanceof Error ? e.message : t("Something went wrong."));
    }
    setBusy(false);
  };

  return (
    <Popover
      width={340}
      align="right"
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle} title={t("Share your exams")}>
          <Share2 size={14} /> {t("Share")}
        </button>
      )}
    >
      {() => (
        <div className="p-2 text-sm">
          <p className="mb-3 text-xs text-muted">{t("Only your exam days are shared, never your study plan.")}</p>
          <label className="mb-3 flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={isSharingExams(profile)}
              onChange={(e) => setProfile({ share_exams: e.target.checked })}
            />
            <span>
              {t("Show my exam dates to friends")}
              <span className="block text-xs text-muted">
                {t("On their Friends tab{v}.", {
                  v: isSharing(profile) ? "" : t(" (turn on sharing in Friends first)"),
                })}
              </span>
            </span>
          </label>
          <div className="mb-3 flex gap-1">
            <button
              className="btn flex-1 justify-center"
              disabled={busy || !upcoming.length}
              onClick={() => run(async () => setCode(await shareExams()))}
            >
              <Share2 size={13} /> {t("Get a share code")}
            </button>
            <button
              className="btn flex-1 justify-center"
              disabled={!upcoming.length}
              onClick={() => {
                navigator.clipboard.writeText(asText());
                setMsg(t("Copied. Paste it in a chat."));
              }}
            >
              <Copy size={13} /> {t("Copy as text")}
            </button>
          </div>
          {code && (
            <div className="mb-3 rounded-md bg-hover p-2 text-center">
              <div className="text-xs text-muted">{t("Give this code to a classmate:")}</div>
              <div className="font-mono text-lg font-semibold tracking-widest">{code}</div>
            </div>
          )}
          <div className="border-t border-line pt-3">
            <div className="mb-1 text-xs font-medium text-muted">{t("Got a code? Add those exams")}</div>
            <div className="flex gap-1">
              <input
                className="input font-mono uppercase"
                placeholder={t("ABC123")}
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                className="btn"
                disabled={busy || !input.trim()}
                onClick={() =>
                  run(async () => {
                    const n = await importSharedExams(input);
                    setMsg(
                      n
                        ? t("Added {n} {v}.", { n: n, v: n === 1 ? t("exam") : t("exams") })
                        : t("You already have all of these exams."),
                    );
                    setInput("");
                  })
                }
              >
                {t("Add")}
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">{t("Exams are linked to your course with the same name.")}</p>
          </div>
          {msg && <p className="mt-2 text-sm">{msg}</p>}
        </div>
      )}
    </Popover>
  );
}
