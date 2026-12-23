"use client";

import { useState } from "react";
import { ChevronDown, ClockPlus } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { tracksLessons } from "@/lib/lessons";
import { formatEst, studyTasks } from "@/lib/stats";
import { showToast } from "@/lib/toast";
import type { SessionLink } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { MenuItem, MenuLabel, Modal, Popover } from "@/components/ui";
import { EstPicker } from "@/components/planner/SportDialog";
import { timerLabel } from "@/components/planner/PlanGrid";
import { useDayItems } from "./useDayItems";
import { t } from "@/lib/i18n";

/** The most you can add in one go, in minutes. */
const MAX_MINUTES = 8 * 60;
const QUICK = [15, 30, 60, 120];
/** Rows per group in the list; searching finds the rest. */
const SHOWN = 40;

/** The button in My Day for study time you forgot to record. `date` is the day you're looking at. */
export function AddTimeButton({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="btn whitespace-nowrap"
        onClick={() => setOpen(true)}
        title={t("Add study time you forgot to record")}
      >
        <ClockPlus size={14} /> {t("Add time")}
      </button>
      {open && <AddTimeDialog date={date} onClose={() => setOpen(false)} />}
    </>
  );
}

function AddTimeDialog({ date, onClose }: { date: string; onClose: () => void }) {
  const { insert, remove } = useData();
  const today = todayISO();
  const [day, setDay] = useState(date < today ? date : today);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [target, setTarget] = useState<SessionLink | null>(null);
  const tooLong = minutes != null && minutes > MAX_MINUTES;
  const badDay = !day || day > today;

  const save = () => {
    if (!minutes || tooLong || badDay) return;
    const row = insert("sessions", {
      course_id: target?.courseId ?? null,
      ...(target?.chapterId && { chapter_id: target.chapterId }),
      ...(target?.lessonId && { lesson_id: target.lessonId }),
      minutes,
      date: day,
      // Nobody knows the real hour, so `added` keeps this out of the charts per hour of the day.
      ended_at: (day === today ? new Date() : new Date(day + "T12:00")).toISOString(),
      added: true,
    });
    const time = formatEst(minutes);
    showToast(target ? t("{time} added to {label}", { time, label: target.label }) : t("{time} added", { time }), {
      action: { label: t("Undo"), run: () => remove("sessions", row.id) },
    });
    onClose();
  };

  return (
    <Modal title={t("Add forgotten time")} onClose={onClose} width={440}>
      <p className="-mt-2 mb-4 text-sm text-muted">
        {t("Studied without the timer? Add it here and it counts in your stats, streak and goals.")}
      </p>
      <div className="mb-4">
        <div className="mb-1 text-sm font-medium">{t("How long did you study?")}</div>
        <EstPicker value={minutes} onChange={setMinutes} choices={QUICK} clearLabel={t("Clear the time")} />
        <p className={`mt-1 text-xs ${tooLong ? "font-medium text-danger" : "text-muted"}`} aria-live="polite">
          {t("You can add up to 8 hours at a time.")}
        </p>
      </div>
      <div className="mb-4">
        <div className="mb-1 text-sm font-medium">{t("What did you study?")}</div>
        <TargetPicker day={badDay ? today : day} value={target} onChange={setTarget} />
        <p className="mt-1 text-xs text-muted">{t("Leave it empty to count it without a course.")}</p>
      </div>
      <label className="mb-5 block">
        <span className="mb-1 block text-sm font-medium">{t("Which day?")}</span>
        <input type="date" className="input" value={day} max={today} onChange={(e) => setDay(e.target.value)} />
      </label>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button className="btn btn-primary disabled:opacity-40" onClick={save} disabled={!minutes || tooLong || badDay}>
          {minutes && !tooLong ? t("Add {time}", { time: formatEst(minutes) }) : t("Add time")}
        </button>
      </div>
    </Modal>
  );
}

/** Everything time can go to: that day's plan, a course, a chapter, a lesson or a task. Finished ones too. */
function TargetPicker({
  day,
  value,
  onChange,
}: {
  day: string;
  value: SessionLink | null;
  onChange: (v: SessionLink | null) => void;
}) {
  const { courses, chapters, lessons, tasks, contexts, profile, activeTerm, coursesForTerm } = useData();
  const { all } = useDayItems(day);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const courseOf = (id?: string | null) => courses.find((c) => c.id === id);
  const taskLink = (tk: { id: string; title: string; course_id?: string | null }): SessionLink => {
    const c = courseOf(tk.course_id);
    return { itemId: tk.id, courseId: c?.id ?? null, label: c ? `${c.name} · ${tk.title}` : tk.title };
  };
  const study = studyTasks(tasks, contexts);
  const studyIds = new Set(study.map((x) => x.id));

  const planned = all.flatMap((it): SessionLink[] => {
    if (it.kind === "task") return studyIds.has(it.task.id) ? [taskLink(it.task)] : [];
    const b = it.block;
    if (b.kind === "sport") return [];
    const task = b.task_id && study.find((x) => x.id === b.task_id);
    if (task) return [taskLink(task)];
    const course = courseOf(b.course_id);
    return [
      {
        itemId: b.id,
        courseId: b.kind === "custom" ? null : (course?.id ?? null),
        chapterId: b.chapter_id ?? null,
        lessonId: b.lesson_id ?? null,
        label: timerLabel(
          b,
          course,
          chapters.find((c) => c.id === b.chapter_id),
          lessons.find((l) => l.id === b.lesson_id),
        ),
      },
    ];
  });
  const plannedIds = new Set(planned.map((p) => p.itemId));
  // This semester's courses; searching looks through the other semesters as well.
  const list = query ? courses : coursesForTerm(activeTerm);
  const groups = [
    { label: day === todayISO() ? t("Today's plan") : t("Planned that day"), items: planned },
    {
      label: t("Courses"),
      items: list.map((c): SessionLink => ({ itemId: c.id, courseId: c.id, label: c.name })),
    },
    {
      label: t("Chapters"),
      items: list.flatMap((c) =>
        chapters
          .filter((ch) => ch.course_id === c.id)
          .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
          .map(
            (ch): SessionLink => ({
              itemId: ch.id,
              courseId: c.id,
              chapterId: ch.id,
              label: `${c.name} · ${ch.title}`,
            }),
          ),
      ),
    },
    {
      label: t("Lessons"),
      items: list
        .filter((c) => tracksLessons(c, profile))
        .flatMap((c) =>
          lessons
            .filter((l) => l.course_id === c.id)
            .sort((a, b) => a.sort - b.sort)
            .map(
              (l): SessionLink => ({
                itemId: l.id,
                courseId: c.id,
                lessonId: l.id,
                label: `${c.name} · ${l.title}`,
              }),
            ),
        ),
    },
    {
      label: t("Tasks"),
      // Open tasks first, then the ones you finished last: you may well have ticked it off already.
      items: study
        .filter((x) => !plannedIds.has(x.id))
        .sort(
          (a, b) =>
            Number(a.status === "done") - Number(b.status === "done") ||
            (b.completed_at ?? "").localeCompare(a.completed_at ?? "") ||
            a.sort - b.sort,
        )
        .map(taskLink),
    },
  ]
    .map((g) => ({ ...g, items: g.items.filter((i) => !query || i.label.toLowerCase().includes(query)) }))
    .filter((g) => g.items.length);

  // The course shows as its icon, so its name is dropped from the front of a chapter, lesson or task.
  const row = (l: SessionLink) => {
    const c = courseOf(l.courseId);
    const short = c && l.label.startsWith(`${c.name} · `) ? l.label.slice(c.name.length + 3) : l.label;
    return (
      <>
        {c ? <Icon value={c.icon} size={13} /> : <span className="w-[13px] shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-left" title={l.label}>
          {short}
        </span>
      </>
    );
  };

  return (
    <Popover
      width={398}
      trigger={({ open, toggle }) => (
        <button
          type="button"
          className="btn w-full min-w-0 justify-between"
          aria-expanded={open}
          onClick={() => {
            setQ("");
            toggle();
          }}
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            {value ? (
              row(value)
            ) : (
              <span className="truncate font-normal text-muted">{t("Pick a course, chapter or task…")}</span>
            )}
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
              placeholder={t("Search…")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {value && !query && (
            <MenuItem
              onClick={() => {
                onChange(null);
                close();
              }}
            >
              <span className="w-[13px] shrink-0" />
              {t("No course")}
            </MenuItem>
          )}
          {groups.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted">
              {query ? t("Nothing matches “{q}”.", { q }) : t("No courses or tasks yet.")}
            </p>
          )}
          {groups.map((g) => (
            <div key={g.label}>
              <MenuLabel>{g.label}</MenuLabel>
              {g.items.slice(0, SHOWN).map((it) => (
                <MenuItem
                  key={it.itemId}
                  active={value?.itemId === it.itemId}
                  onClick={() => {
                    onChange(it);
                    close();
                  }}
                >
                  {row(it)}
                </MenuItem>
              ))}
              {g.items.length > SHOWN && (
                <p className="px-2 py-1 text-xs text-muted">
                  {t("{n} more: search to find them", { n: g.items.length - SHOWN })}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Popover>
  );
}
