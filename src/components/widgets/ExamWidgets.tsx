"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, Flame, RotateCcw } from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, isRestDay, studyItems } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import { formatMinutes, freshFriendStats, minutesOn, streak, studyTasks, weekMinutes } from "@/lib/stats";
import { getBackend, type PublicProfile } from "@/lib/backend";
import type { Chapter, Exam, Lesson, Profile, SessionLink, Widget, WidgetConfigs } from "@/lib/types";
import { Field } from "../ui";
import { Icon } from "../Icon";
import { isItemDone, useDayItems, type DayItem } from "../day/useDayItems";
import { blockLabel } from "../planner/PlanGrid";
import { useWidgetConfig } from "./FocusWidgets";
import { PlayButton } from "../focus/PlayButton";

// =====================================================================
// Today's plan: the same list as My Day (planned, exam plan and due soon)
// =====================================================================

export function TodayPlanWidget({ widget }: { widget: Widget }) {
  const { profile } = useData();
  const cfg = widget.config as WidgetConfigs["todayplan"];
  const today = todayISO();
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Today's plan"}</h3>
        <Link href="/day" className="text-xs text-muted hover:text-text">
          Open My Day
        </Link>
      </div>
      <PlanDay date={today} heading={cfg.showTomorrow ? "Today" : null} restDay={isRestDay(today, profile)} />
      {cfg.showTomorrow && (
        <div className="mt-3 border-t border-line pt-2">
          <PlanDay date={addDays(today, 1)} heading="Tomorrow" restDay={isRestDay(addDays(today, 1), profile)} />
        </div>
      )}
    </div>
  );
}

function PlanDay({ date, heading, restDay }: { date: string; heading: string | null; restDay: boolean }) {
  const { all } = useDayItems(date);
  const done = all.filter(isItemDone).length;
  return (
    <div>
      {(heading || all.length > 0) && (
        <div className="mb-1 flex items-center text-xs font-medium text-muted">
          {heading ?? `${done} of ${all.length} done`}
          {heading && all.length > 0 && (
            <span className="ml-auto tabular-nums">
              {done}/{all.length}
            </span>
          )}
        </div>
      )}
      {all.length === 0 ? (
        <p className="py-1 text-sm text-muted">{restDay ? "Rest day. Enjoy it." : "Nothing planned."}</p>
      ) : (
        all.map((it) => (
          <PlanItem key={it.kind === "block" ? it.block.id : it.task.id} item={it} canStart={date === todayISO()} />
        ))
      )}
    </div>
  );
}

function PlanItem({ item, canStart }: { item: DayItem; canStart: boolean }) {
  const { courses, chapters, lessons, toggleBlockDone, setTaskStatus } = useData();
  const done = isItemDone(item);
  const courseId = item.kind === "block" ? item.block.course_id : item.task.course_id;
  const course = courses.find((c) => c.id === courseId);
  let label: React.ReactNode;
  // The same play button as in My Day: start the timer for this, and the time counts for its chapter or lesson.
  let link: SessionLink | null = null;
  if (item.kind === "task") {
    label = item.task.title;
    link = {
      itemId: item.task.id,
      courseId: item.task.course_id ?? null,
      label: course ? `${course.name} · ${item.task.title}` : item.task.title,
    };
  } else {
    const b = item.block;
    const chapter = chapters.find((c) => c.id === b.chapter_id);
    const lesson = lessons.find((l) => l.id === b.lesson_id);
    if (b.kind !== "sport")
      link = {
        itemId: b.id,
        courseId: b.kind === "custom" ? null : (b.course_id ?? null),
        chapterId: b.chapter_id ?? null,
        lessonId: b.lesson_id ?? null,
        label:
          (course && b.kind !== "custom" ? `${course.name} · ` : "") +
          (b.kind === "review" ? "Review: " : "") +
          blockLabel(b, course, chapter, lesson),
      };
    label = (
      <>
        {b.kind === "review" && <RotateCcw size={11} className="mr-1 inline align-[-1px] text-muted" />}
        {b.kind === "review" ? "Review: " : ""}
        {blockLabel(b, course, chapter, lesson)}
      </>
    );
  }
  return (
    <div className="flex items-start gap-2 py-1 text-sm">
      <button
        onClick={(e) => {
          if (item.kind === "task") return setTaskStatus(item.task, done ? "todo" : "done");
          const next = toggleBlockDone(item.block);
          if (next === "ready" || next === "mastered") {
            const r = e.currentTarget.getBoundingClientRect();
            confetti({ x: r.left + 8, y: r.top + 8 }, next === "mastered" ? "big" : "small");
          }
        }}
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line"
        style={done ? { background: "var(--st-ready)", borderColor: "var(--st-ready)", color: "#fff" } : undefined}
        aria-pressed={done}
        title={done ? "Mark as not done" : "Mark as done"}
      >
        {done && <Check size={11} strokeWidth={3} />}
      </button>
      <div className={`min-w-0 flex-1 ${done ? "text-muted line-through" : ""}`}>
        <div className="truncate">{label}</div>
        {course && !(item.kind === "block" && item.block.kind === "custom") && (
          <div className="flex items-center gap-1 truncate text-xs text-muted">
            <Icon value={course.icon} size={11} /> {course.name}
          </div>
        )}
      </div>
      {canStart && !done && link && (
        <span className="-my-1 shrink-0">
          <PlayButton link={link} />
        </span>
      )}
    </div>
  );
}

/** Title and "also show tomorrow" (used by Today's plan and Today's classes). */
export function TodayPlanEditor({ widget, def = "Today's plan" }: { widget: Widget; def?: string }) {
  const [cfg, set] = useWidgetConfig<"todayplan">(widget);
  return (
    <div>
      <Field label="Title">
        <input
          className="input"
          placeholder={def}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.showTomorrow} onChange={(e) => set({ showTomorrow: e.target.checked })} />
        Also show tomorrow
      </label>
    </div>
  );
}

// =====================================================================
// Next exams: countdown and how ready you are
// =====================================================================

export function ExamsWidget({ widget }: { widget: Widget }) {
  const { exams, courses, chapters, lessons, blocks, profile, today } = useData();
  const cfg = widget.config as WidgetConfigs["exams"];
  const next = exams.filter((e) => e.date >= today).slice(0, cfg.count ?? 3);
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Next exams"}</h3>
        <Link href="/exams" className="text-xs text-muted hover:text-text">
          All exams
        </Link>
      </div>
      {next.length === 0 && (
        <Link href="/exams" className="block py-2 text-sm text-muted hover:text-text">
          <CalendarClock size={14} className="mr-1 inline" /> Add your exams
        </Link>
      )}
      <div className="flex flex-col gap-3">
        {next.map((e, i) => {
          const course = courses.find((c) => c.id === e.course_id);
          // Chapters or lessons, whatever you plan with (Exams > Plan settings), like the panic meter.
          const list = e.course_id ? studyItems(e.course_id, profile?.plan_what ?? "chapters", chapters, lessons) : [];
          const ready = list.filter((x) => x.need !== "study").length;
          const unit = list.some((x) => x.lesson_id) ? "lessons" : "chapters";
          const left = daysUntil(e.date);
          return (
            <div key={e.id} className="flex items-center gap-3">
              <div
                className="flex w-12 shrink-0 flex-col items-center rounded-lg py-1"
                style={{
                  background: left <= 3 ? "var(--st-todo)" : "var(--hover)",
                  color: left <= 3 ? "#fff" : "var(--text)",
                }}
              >
                <span className={`${i === 0 ? "text-xl" : "text-lg"} font-bold leading-none tabular-nums`}>{left}</span>
                <span className="text-[10px] leading-tight opacity-80">{left === 1 ? "day" : "days"}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 truncate text-sm font-medium">
                  {course && <Icon value={course.icon} size={13} />}
                  <span className="truncate">{e.title || course?.name || "Exam"}</span>
                </div>
                <div className="text-xs text-muted">
                  {new Date(e.date + "T12:00").toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                  {cfg.showDetails !== false && e.time && ` · ${e.time}`}
                  {cfg.showDetails !== false && e.location && ` · ${e.location}`}
                </div>
                {list.length > 0 && (
                  <>
                    <div
                      className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover"
                      title={`${ready} of ${list.length} ${unit} ${unit === "lessons" ? "done" : "ready"}`}
                    >
                      <div
                        className="h-full rounded-full bg-[var(--st-ready)]"
                        style={{ width: `${(ready / list.length) * 100}%` }}
                      />
                    </div>
                    {cfg.showDetails !== false && (
                      <ExamPlanLine
                        ready={ready}
                        total={list.length}
                        unit={unit}
                        planned={
                          blocks.filter(
                            (b) =>
                              b.plan !== "week" &&
                              b.course_id === e.course_id &&
                              !b.done &&
                              b.date >= today &&
                              b.date <= e.date,
                          ).length
                        }
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** "3/5 ready · 4 planned": how far along you are, and a nudge when nothing is planned yet. */
function ExamPlanLine({
  ready,
  total,
  unit,
  planned,
}: {
  ready: number;
  total: number;
  unit: string;
  planned: number;
}) {
  const allReady = ready >= total;
  return (
    <div className="mt-0.5 flex gap-2 text-[11px] text-muted tabular-nums">
      <span>
        {ready}/{total} {unit === "lessons" ? "done" : "ready"}
      </span>
      {!allReady && (
        <Link
          href="/exams"
          className={planned ? "hover:text-text" : "font-medium text-[var(--st-todo-fg)] hover:underline"}
          title={planned ? "Study blocks still to do before the exam" : "Plan it on the Exams tab (or press Auto-fill)"}
        >
          {planned ? `${planned} planned` : "nothing planned"}
        </Link>
      )}
    </div>
  );
}

export function CountEditor({
  widget,
  label,
  def,
  details = false,
}: {
  widget: Widget;
  label: string;
  def: string;
  /** Next exams: the "show time and room" switch. */
  details?: boolean;
}) {
  const [cfg, set] = useWidgetConfig<"exams">(widget);
  return (
    <div>
      <Field label="Title">
        <input
          className="input"
          placeholder={def}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={label}>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => set({ count: n })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.count ?? 3) === n ? "border-accent bg-hover" : "border-line"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>
      {details && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={cfg.showDetails !== false}
            onChange={(e) => set({ showDetails: e.target.checked })}
          />
          Show the time, the room and how much is planned
        </label>
      )}
    </div>
  );
}

// =====================================================================
// Friends: who's studying now and this week's top
// =====================================================================

export function FriendsWidget({ widget }: { widget: Widget }) {
  const { profile, user, sessions, tasks, contexts, blocks } = useData();
  const cfg = widget.config as WidgetConfigs["friends"];
  const [friends, setFriends] = useState<PublicProfile[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const key = (profile?.friends ?? []).join(",");

  // Live updates instead of asking every minute: only changes are downloaded.
  useEffect(() => {
    const ids = key ? key.split(",") : [];
    if (!ids.length) {
      const t = setTimeout(() => setFriends([]), 0);
      return () => clearTimeout(t);
    }
    return getBackend().watchPublicProfiles(ids, (list) => {
      setFriends(list);
      setNow(Date.now());
    });
  }, [key]);
  // Keeps "studying right now" honest as time passes.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const studying = friends.filter((f) => f.studying && new Date(f.studying.until).getTime() > now);
  const me = {
    uid: user?.uid ?? "me",
    name: "You",
    weekMinutes: weekMinutes(sessions),
    streak: streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days,
    todayMinutes: minutesOn(sessions, todayISO()),
  };
  const board = [me, ...friends.map((f) => freshFriendStats(f))]
    .sort((a, b) => b.weekMinutes - a.weekMinutes)
    .slice(0, cfg.count ?? 3);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Friends"}</h3>
        <Link href="/friends" className="text-xs text-muted hover:text-text">
          Friends
        </Link>
      </div>
      {!key ? (
        <Link href="/friends" className="block py-2 text-sm text-muted hover:text-text">
          Add friends on the Friends tab to see them here.
        </Link>
      ) : (
        <>
          <div className="mb-2 text-xs text-muted">
            {studying.length
              ? `Studying now: ${studying.map((f) => f.name + (f.studying?.course ? ` (${f.studying.course})` : "")).join(", ")}`
              : "Nobody is studying right now."}
          </div>
          {board.map((p, i) => (
            <div key={p.uid} className="flex items-center gap-2 py-1 text-sm">
              <span className="w-4 text-center text-xs font-semibold tabular-nums text-muted">{i + 1}</span>
              <span className={`min-w-0 flex-1 truncate ${p.name === "You" ? "font-semibold" : ""}`}>{p.name}</span>
              <span className="flex items-center gap-0.5 text-xs text-muted" title="Streak">
                <Flame size={11} color="var(--st-mastered)" /> {p.streak}
              </span>
              <span className="w-14 text-right text-xs tabular-nums">{formatMinutes(p.weekMinutes)}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// =====================================================================
// Panic meter: chapters still to learn against study days left
// =====================================================================

const PANIC_LEVELS = [
  { max: 0, label: "All done", emoji: "😌", color: "var(--st-mastered)" },
  { max: 0.35, label: "Chill", emoji: "🙂", color: "var(--st-ready)" },
  { max: 0.75, label: "On track", emoji: "😐", color: "var(--st-ready)" },
  { max: 1.25, label: "Get going", emoji: "😬", color: "var(--tag-yellow-fg)" },
  { max: 2, label: "Worried", emoji: "😰", color: "var(--tag-orange-fg)" },
  { max: Infinity, label: "PANIC", emoji: "😱", color: "var(--st-todo)" },
];

/** Chapters left, study days left (rest days and the exam day don't count) and how bad it is. */
export function panicFor(
  exam: Exam,
  chapters: Chapter[],
  profile: Profile | null,
  lessons: Lesson[] = [],
): {
  left: number;
  total: number;
  unit: "chapters" | "lessons";
  days: number;
  perDay: number;
  score: number;
  level: (typeof PANIC_LEVELS)[number];
} {
  const list = exam.course_id ? studyItems(exam.course_id, profile?.plan_what ?? "chapters", chapters, lessons) : [];
  const unit = list.some((x) => x.lesson_id) ? "lessons" : "chapters";
  const left = list.filter((x) => x.need === "study").length;
  let days = 0;
  for (let d = todayISO(); d < exam.date; d = addDays(d, 1)) if (!isRestDay(d, profile)) days++;
  const perDay = left === 0 ? 0 : days === 0 ? Infinity : left / days;
  const level = PANIC_LEVELS.find((l) => perDay <= l.max)!;
  // 0 to 1 for the needle: 2 chapters a day or more is the far end.
  const score = Math.min(1, perDay / 2);
  return { left, total: list.length, unit, days, perDay, score, level };
}

export function PanicWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const { exams, courses, chapters, lessons, profile } = useData();
  const cfg = widget.config as WidgetConfigs["panic"];
  const upcoming = exams.filter((e) => e.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
  const picked = cfg.examIds?.length ? upcoming.filter((e) => cfg.examIds!.includes(e.id)) : upcoming.slice(0, 1);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Panic meter"}</h3>
        <button onClick={onEdit} className="text-xs text-muted hover:text-text">
          {cfg.examIds?.length ? "Change exams" : "Next exam"}
        </button>
      </div>
      {picked.length === 0 && (
        <Link href="/exams" className="block py-2 text-sm text-muted hover:text-text">
          <CalendarClock size={14} className="mr-1 inline" /> Add an exam to see how worried you should be
        </Link>
      )}
      {picked.length === 1 && <PanicGauge exam={picked[0]} />}
      {picked.length > 1 && (
        <div className="flex flex-col gap-3">
          {picked.map((e) => {
            const p = panicFor(e, chapters, profile, lessons);
            const course = courses.find((c) => c.id === e.course_id);
            return (
              <div key={e.id}>
                <div className="mb-1 flex items-center gap-1 text-sm">
                  {course && <Icon value={course.icon} size={13} />}
                  <span className="min-w-0 flex-1 truncate font-medium">{e.title || course?.name || "Exam"}</span>
                  <span className="shrink-0 text-xs font-semibold" style={{ color: p.level.color }}>
                    {p.level.emoji} {p.level.label}
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-hover">
                  <div
                    className="h-full rounded-full transition-[width]"
                    style={{ width: `${Math.max(4, p.score * 100)}%`, background: p.level.color }}
                  />
                </div>
                <div className="mt-0.5 text-xs text-muted">{panicLine(p)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function panicLine(p: ReturnType<typeof panicFor>) {
  if (p.total === 0) return `No ${p.unit} added to this course yet`;
  if (p.left === 0) return `All ${p.total} ${p.unit} ${p.unit === "lessons" ? "done" : "ready"}`;
  const days = `${p.days} study ${p.days === 1 ? "day" : "days"}`;
  const rate = p.days === 0 ? "exam is next" : `${p.perDay.toFixed(1).replace(/\.0$/, "")} a day`;
  return `${p.left} of ${p.total} ${p.unit} to go · ${days} · ${rate}`;
}

/** A half-circle meter for one exam. */
function PanicGauge({ exam }: { exam: Exam }) {
  const { courses, chapters, lessons, profile } = useData();
  const p = panicFor(exam, chapters, profile, lessons);
  const course = courses.find((c) => c.id === exam.course_id);
  // Needle angle: -90deg (calm, left) to 90deg (panic, right).
  const angle = -90 + p.score * 180;
  const arc = (from: number, to: number) => {
    const pt = (t: number) => {
      const a = Math.PI * (1 - t);
      return `${60 + 48 * Math.cos(a)} ${60 - 48 * Math.sin(a)}`;
    };
    return `M ${pt(from)} A 48 48 0 0 1 ${pt(to)}`;
  };
  const zones = [
    { from: 0, to: 0.375, color: "var(--st-ready)" },
    { from: 0.385, to: 0.625, color: "var(--tag-yellow-fg)" },
    { from: 0.635, to: 0.875, color: "var(--tag-orange-fg)" },
    { from: 0.885, to: 1, color: "var(--st-todo)" },
  ];
  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 120 70"
        className="w-full max-w-[220px]"
        role="img"
        aria-label={`Panic level: ${p.level.label}`}
      >
        {zones.map((z) => (
          <path key={z.from} d={arc(z.from, z.to)} fill="none" stroke={z.color} strokeWidth={10} opacity={0.85} />
        ))}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: "60px 60px", transition: "transform 0.6s" }}>
          <line x1={60} y1={60} x2={60} y2={20} stroke="var(--text)" strokeWidth={2.5} strokeLinecap="round" />
        </g>
        <circle cx={60} cy={60} r={4.5} fill="var(--text)" />
      </svg>
      <div className="-mt-1 text-lg font-bold" style={{ color: p.level.color }}>
        {p.level.emoji} {p.level.label}
      </div>
      <div className="mt-1 flex items-center gap-1 text-sm font-medium">
        {course && <Icon value={course.icon} size={13} />}
        <span className="truncate">{exam.title || course?.name || "Exam"}</span>
        <span className="text-muted">· {daysUntil(exam.date)}d</span>
      </div>
      <div className="mt-0.5 text-center text-xs text-muted">{panicLine(p)}</div>
    </div>
  );
}

export function PanicEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"panic">(widget);
  const { exams, courses } = useData();
  const upcoming = exams.filter((e) => e.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
  const ids = cfg.examIds ?? [];
  return (
    <div>
      <Field label="Title">
        <input
          className="input"
          placeholder="Panic meter"
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <span className="mb-1 block text-xs font-medium text-muted">Which exams</span>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input type="radio" checked={ids.length === 0} onChange={() => set({ examIds: [] })} />
        Just the next exam
      </label>
      {upcoming.map((e) => {
        const course = courses.find((c) => c.id === e.course_id);
        const on = ids.includes(e.id);
        return (
          <label key={e.id} className="flex items-center gap-2 py-1 text-sm">
            <input
              type="checkbox"
              checked={on}
              onChange={() => set({ examIds: on ? ids.filter((x) => x !== e.id) : [...ids, e.id] })}
            />
            {course && <Icon value={course.icon} size={13} />}
            <span className="min-w-0 flex-1 truncate">{e.title || course?.name || "Exam"}</span>
            <span className="text-xs text-muted">
              {new Date(e.date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </span>
          </label>
        );
      })}
      <p className="mt-2 text-xs text-muted">
        It compares the chapters that are still to-do or active (or the lessons still to do, if you plan lessons) with
        the study days left before the exam. Rest days don&apos;t count. Two or more a day is full panic.
      </p>
    </div>
  );
}
