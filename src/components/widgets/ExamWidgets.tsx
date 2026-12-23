"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  CircleCheck,
  Coffee,
  Flame,
  Hourglass,
  PartyPopper,
  RotateCcw,
  Siren,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, isRestDay, studyItems } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import { advTime, shortHours, studiedByChapter } from "@/lib/chapterTime";
import { formatMinutes, freshFriendStats, minutesOn, streak, studyTasks, weekMinutes, withLiveTime } from "@/lib/stats";
import { getBackend, type PublicProfile } from "@/lib/backend";
import type { Chapter, Exam, Lesson, Profile, SessionLink, Widget, WidgetConfigs } from "@/lib/types";
import { Field } from "../ui";
import { Icon } from "../Icon";
import { isItemDone, useDayItems, type DayItem } from "../day/useDayItems";
import { blockLabel, timerLabel } from "../planner/PlanGrid";
import { useWidgetConfig } from "./FocusWidgets";
import { PlayButton } from "../focus/PlayButton";
import { dateLocale, t, tx } from "@/lib/i18n";
import { isInRoom, isStudying } from "@/lib/presence";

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
        <h3 className="text-sm font-semibold">{cfg.title || t("Today's plan")}</h3>
        <Link href="/day" className="text-xs text-muted hover:text-text">
          {t("Open My Day")}
        </Link>
      </div>
      <PlanDay date={today} heading={cfg.showTomorrow ? t("Today") : null} restDay={isRestDay(today, profile)} />
      {cfg.showTomorrow && (
        <div className="mt-3 border-t border-line pt-2">
          <PlanDay date={addDays(today, 1)} heading={t("Tomorrow")} restDay={isRestDay(addDays(today, 1), profile)} />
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
          {heading ?? t("{done} of {length} done", { done: done, length: all.length })}
          {heading && all.length > 0 && (
            <span className="ml-auto tabular-nums">
              {done}/{all.length}
            </span>
          )}
        </div>
      )}
      {all.length === 0 ? (
        <p className="py-1 text-sm text-muted">{restDay ? t("Rest day. Enjoy it.") : t("Nothing planned.")}</p>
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
  // A block for the whole course already shows the course's name.
  let showCourse = !!course;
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
    showCourse = !!course && b.kind !== "custom" && blockLabel(b, course, chapter, lesson) !== course.name;
    if (b.kind !== "sport")
      link = {
        itemId: b.id,
        courseId: b.kind === "custom" ? null : (b.course_id ?? null),
        chapterId: b.chapter_id ?? null,
        lessonId: b.lesson_id ?? null,
        label: timerLabel(b, course, chapter, lesson),
      };
    label = (
      <>
        {b.kind === "review" && <RotateCcw size={11} className="mr-1 inline align-[-1px] text-muted" />}
        {b.kind === "review" ? t("Review: ") : ""}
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
        title={done ? t("Mark as not done") : t("Mark as done")}
      >
        {done && <Check size={11} strokeWidth={3} />}
      </button>
      <div className={`min-w-0 flex-1 ${done ? "text-muted line-through" : ""}`}>
        <div className="truncate">{label}</div>
        {course && showCourse && (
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
export function TodayPlanEditor({ widget, def = t("Today's plan") }: { widget: Widget; def?: string }) {
  const [cfg, set] = useWidgetConfig<"todayplan">(widget);
  return (
    <div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={def}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.showTomorrow} onChange={(e) => set({ showTomorrow: e.target.checked })} />
        {t("Also show tomorrow")}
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
        <h3 className="text-sm font-semibold">{cfg.title || t("Next exams")}</h3>
        <Link href="/exams" className="text-xs text-muted hover:text-text">
          {t("All exams")}
        </Link>
      </div>
      {next.length === 0 && (
        <Link href="/exams" className="block py-2 text-sm text-muted hover:text-text">
          <CalendarClock size={14} className="mr-1 inline" /> {t("Add your exams")}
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
                <span className="text-[10px] leading-tight opacity-80">{left === 1 ? t("day") : t("days")}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 truncate text-sm font-medium">
                  {course && <Icon value={course.icon} size={13} />}
                  <span className="truncate">{e.title || course?.name || t("Exam")}</span>
                </div>
                <div className="text-xs text-muted">
                  {new Date(e.date + "T12:00").toLocaleDateString(dateLocale(), {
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
                      title={t("{ready} of {length} {unit} {v}", {
                        ready: ready,
                        length: list.length,
                        unit: t(unit),
                        v: unit === "lessons" ? t("done") : t("ready"),
                      })}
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
        {ready}/{total} {unit === "lessons" ? t("done") : t("ready")}
      </span>
      {!allReady && (
        <Link
          href="/exams"
          className={planned ? "hover:text-text" : "font-medium text-[var(--st-todo-fg)] hover:underline"}
          title={
            planned ? t("Study blocks still to do before the exam") : t("Plan it on the Exams tab (or press Auto-fill)")
          }
        >
          {planned ? t("{planned} planned", { planned: planned }) : t("nothing planned")}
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
      <Field label={t("Title")}>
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
          {t("Show the time, the room and how much is planned")}
        </label>
      )}
    </div>
  );
}

// =====================================================================
// Friends: who's studying now and this week's top
// =====================================================================

export function FriendsWidget({ widget }: { widget: Widget }) {
  const { profile, user, sessions, tasks, contexts, blocks, live } = useData();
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

  // Their own timer, or a study room they're in.
  const studying = friends.filter((f) => isStudying(f, now) || isInRoom(f, now));
  const me = {
    uid: user?.uid ?? "me",
    name: t("You"),
    weekMinutes: weekMinutes(sessions),
    live,
    streak: streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days,
    todayMinutes: minutesOn(sessions, todayISO()),
  };
  const board = [withLiveTime(me, now), ...friends.map((f) => withLiveTime(freshFriendStats(f), now))]
    .sort((a, b) => b.weekMinutes - a.weekMinutes)
    .slice(0, cfg.count ?? 3);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || t("Friends")}</h3>
        <Link href="/friends" className="text-xs text-muted hover:text-text">
          {t("Friends")}
        </Link>
      </div>
      {!key ? (
        <Link href="/friends" className="block py-2 text-sm text-muted hover:text-text">
          {t("Add friends on the Friends tab to see them here.")}
        </Link>
      ) : (
        <>
          <div className="mb-2 text-xs text-muted">
            {studying.length
              ? t("Studying now: {join}", {
                  join: studying
                    .map((f) => {
                      const course = isStudying(f, now) ? f.studying!.course : (f.inRoom?.course ?? null);
                      return f.name + (course ? ` (${course})` : "");
                    })
                    .join(", "),
                })
              : t("Nobody is studying right now.")}
          </div>
          {board.map((p, i) => (
            <div key={p.uid} className="flex items-center gap-2 py-1 text-sm">
              <span className="w-4 text-center text-xs font-semibold tabular-nums text-muted">{i + 1}</span>
              <span className={`min-w-0 flex-1 truncate ${p.name === "You" ? "font-semibold" : ""}`}>{p.name}</span>
              <span className="flex items-center gap-0.5 text-xs text-muted" title={t("Streak")}>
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
// Panic meter: chapters (or estimated time) still to learn against study days left
// =====================================================================

type PanicLevel = { label: string; icon: LucideIcon; color: string };

const PANIC_LEVELS: (PanicLevel & { max: number })[] = [
  { max: 0, label: t("All done"), icon: PartyPopper, color: "var(--st-mastered)" },
  { max: 0.35, label: t("Chill"), icon: Coffee, color: "var(--st-ready)" },
  { max: 0.75, label: t("On track"), icon: CircleCheck, color: "var(--st-ready)" },
  { max: 1.25, label: t("Get going"), icon: Hourglass, color: "var(--tag-yellow-fg)" },
  { max: 2, label: t("Worried"), icon: TriangleAlert, color: "var(--tag-orange-fg)" },
  { max: Infinity, label: t("PANIC"), icon: Siren, color: "var(--st-todo)" },
];
/** The five steps of the mood scale (All done is off the scale). */
const SCALE = PANIC_LEVELS.slice(1);
/** In time, the same steps in minutes a day: 1h, 2h, 3.5h, 5h. Full panic at 6h. */
const TIME_STEPS = [0, 60, 120, 210, 300, Infinity];
const TIME_FULL = 360;

type Panic = {
  left: number;
  total: number;
  unit: "chapters" | "lessons" | "time";
  days: number;
  perDay: number;
  score: number;
  /** Time only: chapters to learn that have no estimate yet. */
  missing: number;
  level: PanicLevel;
};

/** Chapters (or minutes) left, study days left (rest days and the exam day don't count) and how bad it is. */
export function panicFor(
  exam: Exam,
  chapters: Chapter[],
  profile: Profile | null,
  lessons: Lesson[] = [],
  studied: Map<string, number> | null = null,
): Panic {
  const list = exam.course_id ? studyItems(exam.course_id, profile?.plan_what ?? "chapters", chapters, lessons) : [];
  const isLessons = list.some((x) => x.lesson_id);
  const todo = list.filter((x) => x.need === "study");
  let days = 0;
  for (let d = todayISO(); d < exam.date; d = addDays(d, 1)) if (!isRestDay(d, profile)) days++;

  // Time: what's left of the "to ready" estimate of every chapter still to learn (lessons have no estimates).
  if (studied && !isLessons) {
    let left = 0;
    let total = 0;
    let missing = 0;
    for (const it of list) {
      const c = chapters.find((x) => x.id === it.chapter_id);
      if (!c) continue;
      const est = c.est_ready ?? 0;
      total += est;
      if (it.need !== "study") continue;
      if (!est) missing++;
      else left += Math.max(0, est - (studied.get(c.id) ?? 0));
    }
    const perDay = left === 0 ? 0 : days === 0 ? Infinity : left / days;
    const i = TIME_STEPS.findIndex((m) => perDay <= m);
    return {
      left,
      total,
      unit: "time",
      days,
      perDay,
      missing,
      score: Math.min(1, perDay / TIME_FULL),
      level: PANIC_LEVELS[i],
    };
  }

  const left = todo.length;
  const perDay = left === 0 ? 0 : days === 0 ? Infinity : left / days;
  const level = PANIC_LEVELS.find((l) => perDay <= l.max)!;
  // 0 to 1: 2 chapters a day or more is the far end.
  const score = Math.min(1, perDay / 2);
  return { left, total: list.length, unit: isLessons ? "lessons" : "chapters", days, perDay, score, missing: 0, level };
}

/** Panics for the picked exams, in chapters or time as the widget says. */
function usePanics(widget: Widget) {
  const { exams, chapters, lessons, profile, sessions } = useData();
  const cfg = widget.config as WidgetConfigs["panic"];
  const inTime = advTime(profile) && cfg.unit === "time";
  const studied = inTime ? studiedByChapter(sessions) : null;
  const upcoming = exams.filter((e) => e.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
  const picked = cfg.examIds?.length ? upcoming.filter((e) => cfg.examIds!.includes(e.id)) : upcoming.slice(0, 1);
  return picked.map((exam) => ({ exam, p: panicFor(exam, chapters, profile, lessons, studied) }));
}

export function PanicWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["panic"];
  const list = usePanics(widget);
  const style = cfg.style ?? "scale";

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || t("Panic meter")}</h3>
        <button onClick={onEdit} className="text-xs text-muted hover:text-text">
          {cfg.examIds?.length ? t("Change exams") : t("Next exam")}
        </button>
      </div>
      {list.length === 0 && (
        <Link href="/exams" className="block py-2 text-sm text-muted hover:text-text">
          <CalendarClock size={14} className="mr-1 inline" /> {t("Add an exam to see how worried you should be")}
        </Link>
      )}
      {list.length === 1 &&
        (style === "gauge" ? (
          <PanicGauge exam={list[0].exam} p={list[0].p} />
        ) : (
          <PanicScaleOne exam={list[0].exam} p={list[0].p} />
        ))}
      {list.length > 1 && (
        <div className="flex flex-col gap-3.5">
          {list.map(({ exam, p }) => (
            <div key={exam.id}>
              <div className="mb-1.5 flex items-center gap-1.5 text-sm">
                <ExamName exam={exam} />
                <LevelTag p={p} />
              </div>
              {style === "gauge" ? <PanicBar p={p} /> : <PanicScale p={p} h={6} />}
              <div className="mt-1 text-xs text-muted">{panicShort(p)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The amount of work in the widget's unit: "3", "2.5h". */
const panicAmount = (p: Panic, n: number) =>
  p.unit === "time" ? formatMinutes(Math.round(n)) : n.toFixed(1).replace(/\.0$/, "");

function panicRate(p: Panic) {
  if (p.days === 0) return t("exam is next");
  return p.unit === "time"
    ? t("{shortHours} a day", { shortHours: shortHours(p.perDay) })
    : t("{panicAmount} a day", { panicAmount: panicAmount(p, p.perDay) });
}

/** The sentence under the big label: what to do about it. */
function panicAdvice(p: Panic) {
  if (p.total === 0)
    return p.unit === "time" ? t("Add time estimates to your chapters") : t("No {unit} added yet", { unit: t(p.unit) });
  if (p.left === 0) return p.missing ? t("The chapters left have no time estimate yet") : t("Everything is ready");
  if (p.days === 0) return t("The exam is next, no study days left");
  const what = p.unit === "time" ? "" : " " + (p.unit === "lessons" ? t("lessons") : t("chapters"));
  return (
    <>
      {t("Learn")}{" "}
      <b>
        {t("{v}{what} a day", { v: p.unit === "time" ? shortHours(p.perDay) : panicAmount(p, p.perDay), what: what })}
      </b>{" "}
      {t("to be ready")}
    </>
  );
}

function panicLine(p: Panic) {
  if (p.total === 0) return "";
  const days = t("{days} study {v}", { days: p.days, v: p.days === 1 ? t("day") : t("days") });
  const left =
    p.unit === "time"
      ? t("{formatMinutes} of {formatMinutes2} to go", {
          formatMinutes: formatMinutes(Math.round(p.left)),
          formatMinutes2: formatMinutes(p.total),
        })
      : t("{left} of {total} {unit} to go", { left: p.left, total: p.total, unit: t(p.unit) });
  const missing = p.missing ? t(" · {missing} without estimate", { missing: p.missing }) : "";
  return `${left} · ${days}${missing}`;
}

function panicShort(p: Panic) {
  if (p.total === 0)
    return p.unit === "time" ? t("No time estimates yet") : t("No {unit} added yet", { unit: t(p.unit) });
  if (p.left === 0)
    return p.missing ? t("{missing} chapters without estimate", { missing: p.missing }) : t("All ready");
  return t("{panicRate} · {days} study {v}", {
    panicRate: panicRate(p),
    days: p.days,
    v: p.days === 1 ? t("day") : t("days"),
  });
}

function ExamName({ exam }: { exam: Exam }) {
  const { courses } = useData();
  const course = courses.find((c) => c.id === exam.course_id);
  return (
    <>
      {course && <Icon value={course.icon} size={13} />}
      <span className="min-w-0 flex-1 truncate font-medium">{exam.title || course?.name || t("Exam")}</span>
    </>
  );
}

function LevelTag({ p }: { p: Panic }) {
  const L = p.level.icon;
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold" style={{ color: p.level.color }}>
      <L size={12} strokeWidth={2.4} /> {p.level.label}
    </span>
  );
}

/** Five steps from Chill to PANIC, the current one lit and a bit taller. */
function PanicScale({ p, h = 10, labels }: { p: Panic; h?: number; labels?: boolean }) {
  const idx = SCALE.findIndex((l) => l.label === p.level.label);
  return (
    <div role="img" aria-label={t("Panic level: {label}", { label: p.level.label })}>
      <div className="flex items-end gap-1">
        {SCALE.map((l, i) => {
          const L = l.icon;
          return (
            <div key={l.label} className="flex flex-1 flex-col items-center">
              {labels && (
                <L
                  size={16}
                  strokeWidth={2.4}
                  className="mb-1"
                  style={{ color: l.color, visibility: i === idx ? "visible" : "hidden" }}
                />
              )}
              <div
                className="w-full rounded-full transition-all"
                style={{
                  height: i === idx ? h + 4 : h,
                  background: i <= idx ? l.color : "var(--hover)",
                  opacity: i < idx ? 0.35 : 1,
                }}
              />
            </div>
          );
        })}
      </div>
      {labels && (
        <div className="mt-1 flex gap-1">
          {SCALE.map((l, i) => (
            <span
              key={l.label}
              className="flex-1 truncate text-center text-[10px]"
              style={{ color: i === idx ? l.color : "var(--muted)", fontWeight: i === idx ? 600 : 400 }}
            >
              {l.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mood scale for one exam: the mood in big letters, the exam, what to do, and the scale. */
function PanicScaleOne({ exam, p }: { exam: Exam; p: Panic }) {
  const L = p.level.icon;
  return (
    <div>
      <div className="flex items-center gap-2 text-2xl font-bold" style={{ color: p.level.color }}>
        <L size={24} strokeWidth={2.4} /> {p.level.label}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-sm">
        <ExamName exam={exam} />
        <span className="shrink-0 text-xs text-muted">{t("in {daysUntil}d", { daysUntil: daysUntil(exam.date) })}</span>
      </div>
      <div className="mb-3 mt-0.5 text-sm text-muted">{panicAdvice(p)}</div>
      <PanicScale p={p} labels />
      {panicLine(p) && <div className="mt-2 text-xs text-muted">{panicLine(p)}</div>}
    </div>
  );
}

/** The colors along the gauge and the bar, calm to panic. */
const PANIC_GRADIENT = ["var(--st-ready)", "var(--tag-yellow-fg)", "var(--tag-orange-fg)", "var(--st-todo)"];

/** A half-circle gauge for one exam: one smooth bar that fills up, the rate in the middle. */
function PanicGauge({ exam, p }: { exam: Exam; p: Panic }) {
  const L = p.level.icon;
  const gid = `panic-grad-${exam.id}`;
  const R = 80;
  const pt = (t: number) => {
    const a = Math.PI * (1 - t);
    return `${100 + R * Math.cos(a)} ${100 - R * Math.sin(a)}`;
  };
  const arc = (to: number) => `M ${pt(0)} A ${R} ${R} 0 0 1 ${pt(to)}`;
  const fill = p.left === 0 ? 0 : Math.max(0.02, p.score);
  const big =
    p.left === 0 ? "0" : p.days === 0 ? "!" : p.unit === "time" ? shortHours(p.perDay) : panicAmount(p, p.perDay);
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[230px]">
        <svg
          viewBox="0 0 200 112"
          className="w-full"
          role="img"
          aria-label={t("Panic level: {label}", { label: p.level.label })}
        >
          <defs>
            <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={20} y1={0} x2={180} y2={0}>
              {PANIC_GRADIENT.map((c, i) => (
                <stop key={i} offset={i / (PANIC_GRADIENT.length - 1)} style={{ stopColor: c }} />
              ))}
            </linearGradient>
          </defs>
          <path d={arc(1)} fill="none" stroke="var(--hover)" strokeWidth={14} strokeLinecap="round" />
          {fill > 0 && (
            <path
              d={arc(fill)}
              fill="none"
              stroke={`url(#${gid})`}
              strokeWidth={14}
              strokeLinecap="round"
              style={{ transition: "d 0.6s" }}
            />
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
          <L size={22} strokeWidth={2.4} style={{ color: p.level.color }} />
          <span className="mt-1 text-3xl font-bold leading-none">{big}</span>
          <span className="text-[11px] text-muted">
            {p.unit === "time"
              ? t("a day")
              : t("{v} a day", { v: p.unit === "lessons" ? t("lessons") : t("chapters") })}
          </span>
        </div>
      </div>
      <div className="mt-2 text-base font-bold" style={{ color: p.level.color }}>
        {p.level.label}
      </div>
      <div className="flex max-w-full items-center gap-1.5 text-sm">
        <ExamName exam={exam} />
        <span className="shrink-0 text-muted">{t("· {daysUntil}d", { daysUntil: daysUntil(exam.date) })}</span>
      </div>
      <div className="mt-0.5 text-center text-xs text-muted">
        {p.total === 0 || p.left === 0 ? panicShort(p) : panicLine(p)}
      </div>
    </div>
  );
}

/** The gauge as a straight bar, for several exams. The colors stay where they are on the full bar. */
function PanicBar({ p }: { p: Panic }) {
  const fill = p.left === 0 ? 0 : Math.max(0.03, p.score);
  return (
    <div
      className="h-2.5 overflow-hidden rounded-full bg-hover"
      role="img"
      aria-label={t("Panic level: {label}", { label: p.level.label })}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{
          width: `${fill * 100}%`,
          backgroundImage: `linear-gradient(to right, ${PANIC_GRADIENT.join(", ")})`,
          backgroundSize: `${fill ? 100 / fill : 100}% 100%`,
        }}
      />
    </div>
  );
}

export function PanicEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"panic">(widget);
  const { exams, courses, profile } = useData();
  const upcoming = exams.filter((e) => e.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
  const ids = cfg.examIds ?? [];
  const style = cfg.style ?? "scale";
  const unit = cfg.unit ?? "chapters";
  const pill = (on: boolean) =>
    `h-8 rounded-md border text-xs ${on ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`;
  return (
    <div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={t("Panic meter")}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={t("Design")}>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ["scale", t("Mood scale")],
              ["gauge", t("Gauge")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ style: id })}
              aria-pressed={style === id}
              className={pill(style === id)}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>
      {advTime(profile) && (
        <Field label={t("Count in")}>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ["chapters", t("Chapters")],
                ["time", t("Time")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => set({ unit: id })}
                aria-pressed={unit === id}
                className={pill(unit === id)}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>
      )}
      <span className="mb-1 block text-xs font-medium text-muted">{t("Which exams")}</span>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input type="radio" checked={ids.length === 0} onChange={() => set({ examIds: [] })} />
        {t("Just the next exam")}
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
            <span className="min-w-0 flex-1 truncate">{e.title || course?.name || t("Exam")}</span>
            <span className="text-xs text-muted">
              {new Date(e.date + "T12:00").toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
            </span>
          </label>
        );
      })}
      <p className="mt-2 text-xs text-muted">
        {tx(
          "It compares the chapters that are still to-do or active (or the lessons still to do, if you plan lessons) with the study days left before the exam. Rest days don't count. Two or more a day is full panic.{v}",
          {
            v:
              advTime(profile) &&
              t(
                " In time, it adds up what's left of each chapter's time-to-ready estimate (minus the time you already studied on it). Six hours or more a day is full panic.",
              ),
          },
        )}
      </p>
    </div>
  );
}
