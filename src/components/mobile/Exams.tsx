"use client";

/** Plan > Exams on phones: the next exam big, the others in a list, and the study plan day by day. */
import { useState } from "react";
import { CalendarClock, ChevronRight, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useData } from "@/lib/data";
import { tagBg, tagFg } from "@/lib/constants";
import { daysUntil, todayISO } from "@/lib/dates";
import { isRestDay, studyItems } from "@/lib/plan";
import type { Exam } from "@/lib/types";
import { confirmDelete } from "../Dialogs";
import { Icon } from "../Icon";
import { Modal } from "../ui";
import { PlanKindProvider, examColors, isWeekBlock } from "../planner/PlanGrid";
import { HeaderButton, RowCard, SectionTitle } from "./kit";
import { DaySlots, ExamBanner } from "./DayItems";
import { PlanHeader } from "./Planner";
import { WeekStrip } from "./WeekStrip";
import { dateLocale, t } from "@/lib/i18n";

const longDate = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" });

function useExamInfo(exam: Exam) {
  const { courses, chapters, lessons, blocks, profile, today } = useData();
  const course = courses.find((c) => c.id === exam.course_id);
  const items = exam.course_id ? studyItems(exam.course_id, profile?.plan_what ?? "chapters", chapters, lessons) : [];
  return {
    course,
    name: exam.title || course?.name || t("Exam"),
    done: items.filter((x) => x.need !== "study").length,
    total: items.length,
    planned: blocks.filter(
      (b) =>
        !isWeekBlock(b) &&
        !!b.course_id &&
        b.course_id === exam.course_id &&
        !b.done &&
        b.date >= today &&
        b.date <= exam.date,
    ).length,
  };
}

const inDays = (n: number) => (n === 0 ? t("Today") : n === 1 ? t("Tomorrow") : t("{n} days", { n }));

function NextExam({ exam, onOpen }: { exam: Exam; onOpen: () => void }) {
  const { profile } = useData();
  const { course, name, done, total, planned } = useExamInfo(exam);
  const ex = examColors(profile?.plan_exam_color);
  const left = daysUntil(exam.date);
  return (
    <button
      className="press relative mb-3 block w-full overflow-hidden rounded-[24px] p-5 text-left"
      style={{ background: ex.solid, color: ex.on }}
      onClick={onOpen}
    >
      <span className="pointer-events-none absolute -top-12 -right-8 h-40 w-40 rounded-full bg-white/10" />
      <span className="relative flex items-start gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium opacity-85">{t("Next exam")}</span>
          <span className="app-title mt-0.5 line-clamp-2 block text-xl leading-snug font-semibold">{name}</span>
          <span className="mt-1 block truncate text-sm opacity-85">
            {[longDate(exam.date), exam.time, exam.location].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="shrink-0 text-center">
          {left > 1 ? (
            <>
              <span className="app-title block text-5xl leading-none font-bold tabular-nums">{left}</span>
              <span className="text-xs font-medium opacity-85">{t("days")}</span>
            </>
          ) : (
            <span className="app-title block text-xl font-bold">{inDays(left)}</span>
          )}
        </span>
      </span>
      {total > 0 && (
        <span className="relative mt-4 block">
          <span className="block h-2 overflow-hidden rounded-full bg-current/20">
            <span className="block h-full rounded-full bg-current" style={{ width: `${(done / total) * 100}%` }} />
          </span>
          <span className="mt-1.5 flex justify-between text-xs font-medium opacity-90">
            <span>{t("{done} of {total} ready", { done, total })}</span>
            {course && (
              <span>
                {planned === 1
                  ? t("1 block planned")
                  : planned
                    ? t("{planned} blocks planned", { planned })
                    : t("Nothing planned yet")}
              </span>
            )}
          </span>
        </span>
      )}
    </button>
  );
}

function ExamRow({ exam, onOpen }: { exam: Exam; onOpen: () => void }) {
  const { course, name, done, total } = useExamInfo(exam);
  const left = daysUntil(exam.date);
  const color = course?.color ?? "gray";
  return (
    <button className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-hover" onClick={onOpen}>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
        style={{ background: tagBg(color), color: tagFg(color) }}
      >
        {course ? <Icon value={course.icon} size={19} /> : <CalendarClock size={18} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        <span className="block truncate text-xs text-muted">
          {[longDate(exam.date), exam.time, total > 0 && t("{done} of {total} ready", { done, total })]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      {left >= 0 && (
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
          style={
            left <= 3 ? { background: "var(--st-todo-bg)", color: "var(--st-todo-fg)" } : { background: "var(--hover)" }
          }
        >
          {inDays(left)}
        </span>
      )}
    </button>
  );
}

function ExamSheet({ exam, onEdit, onClose }: { exam: Exam; onEdit: () => void; onClose: () => void }) {
  const { remove } = useData();
  const { name, done, total, planned } = useExamInfo(exam);
  const facts: [string, string][] = [
    [t("Date"), [longDate(exam.date), exam.time].filter(Boolean).join(" · ")],
    ...(exam.location ? ([[t("Room"), exam.location]] as [string, string][]) : []),
    ...(total ? ([[t("Ready"), t("{done} of {total}", { done, total })]] as [string, string][]) : []),
    ...(exam.course_id ? ([[t("Blocks left in your plan"), String(planned)]] as [string, string][]) : []),
  ];
  return (
    <Modal title={name} onClose={onClose}>
      <dl className="divide-y divide-line">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-3">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex gap-2">
        <button
          className="btn flex-1 justify-center text-danger"
          onClick={async () => {
            if (!(await confirmDelete(t("this exam"), t("Your study plan stays.")))) return;
            remove("exams", exam.id);
            onClose();
          }}
        >
          <Trash2 size={15} /> {t("Delete")}
        </button>
        <button className="btn btn-primary flex-1 justify-center" onClick={onEdit}>
          <Pencil size={15} /> {t("Edit")}
        </button>
      </div>
    </Modal>
  );
}

export function MobileExams({
  onEdit,
  onAutoFill,
  onClear,
  settings,
  share,
  msg,
  onDismiss,
}: {
  onEdit: (e: Exam | "new") => void;
  onAutoFill: () => void;
  onClear: () => void;
  settings: React.ReactNode;
  share: React.ReactNode;
  msg: string | null;
  onDismiss: () => void;
}) {
  const { exams, blocks, courses, profile, setProfile } = useData();
  const [date, setDate] = useState(todayISO);
  const [showing, setShowing] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const plan = blocks.filter((b) => !isWeekBlock(b));
  const today = todayISO();
  const upcoming = exams
    .filter((e) => e.date >= today)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const past = exams.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const shown = exams.find((e) => e.id === showing);
  const examColor = examColors(profile?.plan_exam_color).solid;
  const restDates = profile?.plan_rest_dates ?? [];
  const rest = isRestDay(date, profile);
  const ownRest = restDates.includes(date);

  return (
    <div>
      <PlanHeader page="/exams">
        <HeaderButton label={t("Add exam")} onClick={() => onEdit("new")} data-hash-open="add-exam">
          <Plus size={19} />
        </HeaderButton>
      </PlanHeader>

      {exams.length === 0 ? (
        <div className="card px-6 py-8 text-center">
          <p className="app-title text-lg font-semibold">{t("Add your first exam")}</p>
          <p className="mt-1 mb-5 text-sm text-muted">
            {t("Then plan which chapters you'll study on which day, or press Auto-fill.")}
          </p>
          <button className="btn btn-primary w-full justify-center" onClick={() => onEdit("new")}>
            <Plus size={15} /> {t("Add exam")}
          </button>
        </div>
      ) : upcoming.length ? (
        <>
          <NextExam exam={upcoming[0]} onOpen={() => setShowing(upcoming[0].id)} />
          {upcoming.length > 1 && (
            <RowCard>
              {upcoming.slice(1).map((e) => (
                <ExamRow key={e.id} exam={e} onOpen={() => setShowing(e.id)} />
              ))}
            </RowCard>
          )}
        </>
      ) : (
        <p className="card px-5 py-6 text-center text-muted">{t("No upcoming exams. Well done!")}</p>
      )}
      {past.length > 0 && (
        <button
          className="mt-3 flex items-center gap-1 px-1 py-1 text-sm font-medium text-muted"
          onClick={() => setShowPast(!showPast)}
          aria-expanded={showPast}
        >
          <ChevronRight size={15} className={`transition-transform ${showPast ? "rotate-90" : ""}`} />
          {t("Past exams ({length})", { length: past.length })}
        </button>
      )}
      {showPast && (
        <RowCard className="mt-1 opacity-70">
          {past.map((e) => (
            <ExamRow key={e.id} exam={e} onOpen={() => setShowing(e.id)} />
          ))}
        </RowCard>
      )}

      <SectionTitle>{t("Study plan")}</SectionTitle>
      <div className="no-bar -mx-4 [&_.btn]:shrink-0 [&_.btn]:whitespace-nowrap [&>div]:shrink-0 mb-4 flex gap-2 overflow-x-auto px-4 py-0.5">
        <button className="btn" onClick={onAutoFill} disabled={!upcoming.length}>
          <Sparkles size={14} /> {t("Auto-fill")}
        </button>
        {settings}
        {share}
        {plan.length > 0 && (
          <button className="btn" onClick={onClear}>
            <Trash2 size={14} /> {t("Clear")}
          </button>
        )}
      </div>
      {msg && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-[var(--st-ready-bg)] py-2.5 pr-2 pl-4 text-sm">
          <span className="flex-1 py-1">{msg}</span>
          <button className="icon-btn" onClick={onDismiss} aria-label={t("Dismiss")}>
            <X size={15} />
          </button>
        </div>
      )}
      <WeekStrip
        date={date}
        onChange={setDate}
        dots={(d) => [
          ...exams.filter((e) => e.date === d).map(() => examColor),
          ...plan
            .filter((b) => b.date === d)
            .map((b) => tagFg(courses.find((c) => c.id === b.course_id)?.color ?? "gray")),
        ]}
      />
      {exams
        .filter((e) => e.date === date)
        .map((e) => (
          <ExamBanner key={e.id} exam={e} />
        ))}
      <PlanKindProvider value="exam">
        <DaySlots date={date} />
      </PlanKindProvider>
      <label className="flex items-center gap-3 px-1 py-2 text-sm text-muted">
        <input
          type="checkbox"
          checked={rest}
          // A weekly rest day is changed in the plan settings.
          disabled={rest && !ownRest}
          onChange={() =>
            setProfile({
              plan_rest_dates: ownRest
                ? restDates.filter((d) => d !== date)
                : [...restDates.filter((d) => d >= today), date],
            })
          }
        />
        {t("Rest day: Auto-fill skips it")}
      </label>

      {shown && (
        <ExamSheet
          exam={shown}
          onClose={() => setShowing(null)}
          onEdit={() => {
            setShowing(null);
            onEdit(shown);
          }}
        />
      )}
    </div>
  );
}
