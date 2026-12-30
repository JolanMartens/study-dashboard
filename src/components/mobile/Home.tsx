"use client";

/** The first page on phones: focus, what's coming, and today's list. Everything you tick off is one tap away. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Flame, GraduationCap, Hourglass, Play, Plus, Search } from "lucide-react";
import { useData } from "@/lib/data";
import { PRIORITY_RANK } from "@/lib/constants";
import { daysUntil, dueInfo, parseISO, todayISO } from "@/lib/dates";
import { dayISO, formatMinutes, minutesOn, streak, studyTasks, weekStart } from "@/lib/stats";
import { addDaysDate, hhmm, useTimetable } from "@/lib/timetable";
import type { Task } from "@/lib/types";
import { OPEN_PALETTE_EVENT } from "../CommandPalette";
import { DayProgress } from "../day/DayProgress";
import { useDayProgressItems } from "../day/useDayProgressItems";
import { isItemDone, useDayItems } from "../day/useDayItems";
import { useRollover } from "../day/useRollover";
import { useTimer, useTimerPaused } from "../focus/TimerProvider";
import { WEEK } from "../planner/PlanGrid";
import { WidgetBoard, WidgetZone } from "../widgets/Sidebar";
import { AppHeader, HeaderButton, QUICK_ADD_EVENT, RowCard, Segments, useNow } from "./kit";
import { ItemRow } from "./DayItems";
import { TaskRow, useTaskSheet } from "./TaskSheet";
import { dateLocale, t } from "@/lib/i18n";

type View = "today" | "tasks" | "widgets";

export function MobileHome() {
  const { user } = useData();
  const [view, setView] = useState<View>("today");
  const now = useNow();
  useRollover();
  const first = (user?.name ?? "").trim().split(/\s+/)[0];
  const h = now.getHours();
  const hello = h < 5 ? t("Good night") : h < 12 ? t("Good morning") : h < 18 ? t("Good afternoon") : t("Good evening");
  return (
    <div>
      <AppHeader
        sub={now.toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long" })}
        title={first ? `${hello}, ${first}` : hello}
      >
        <HeaderButton
          label={t("Search")}
          data-tour="search"
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
        >
          <Search size={17} />
        </HeaderButton>
      </AppHeader>
      <FocusCard />
      <Glance now={now} />
      <Segments<View>
        value={view}
        onChange={setView}
        options={[
          ["today", t("Today")],
          ["tasks", t("To-dos")],
          ["widgets", t("Widgets")],
        ]}
      />
      {view === "today" && <TodayList />}
      {view === "tasks" && <TaskList />}
      {view === "widgets" && <Widgets />}
    </div>
  );
}

/** Today's study time, this week as bars, and the way into focus mode. */
function FocusCard() {
  const { sessions } = useData();
  const { setFocusMode, running, stopwatch, mode } = useTimer();
  const paused = useTimerPaused();
  const ticking = mode === "stopwatch" ? stopwatch.running : running;
  const monday = weekStart();
  const days = WEEK.map((_, i) => minutesOn(sessions, todayISO(addDaysDate(monday, i))));
  const max = Math.max(...days, 1);
  const todayIdx = (new Date().getDay() + 6) % 7;
  return (
    <section
      className="relative mb-3 flex items-end justify-between gap-4 overflow-hidden rounded-[24px] bg-accent p-5 text-accent-fg"
      data-tour="day-progress"
    >
      <span className="pointer-events-none absolute -top-14 -right-10 h-40 w-40 rounded-full bg-white/10" />
      <span className="pointer-events-none absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-black/8" />
      <div className="relative">
        <div className="text-sm font-medium opacity-85">{t("Studied today")}</div>
        <div className="app-title text-4xl leading-tight font-bold tabular-nums">
          {formatMinutes(minutesOn(sessions, dayISO(0)))}
        </div>
        <button
          className="press mt-3 flex items-center gap-2 rounded-full bg-accent-fg px-4 py-2 font-semibold text-accent"
          onClick={() => setFocusMode(true)}
        >
          <Play size={15} fill="currentColor" /> {ticking || paused ? t("Open timer") : t("Start focus")}
        </button>
      </div>
      <Link
        href="/stats"
        className="relative flex items-end gap-1.5"
        aria-label={t("Study time this week. Open stats")}
      >
        {days.map((m, i) => (
          <span key={i} className="flex flex-col items-center gap-1.5">
            <span className="flex h-20 w-2.5 items-end overflow-hidden rounded-full bg-accent-fg/18">
              <span
                className="w-full rounded-full bg-accent-fg"
                style={{ height: m ? `${Math.max(12, (m / max) * 100)}%` : 0 }}
              />
            </span>
            <span className={`text-[10px] leading-none ${i === todayIdx ? "font-bold" : "opacity-70"}`}>
              {WEEK[i].slice(0, 1)}
            </span>
          </span>
        ))}
      </Link>
    </section>
  );
}

/** Small cards you swipe through: the next class, the next exams, your streak and the end of the semester. */
function Glance({ now }: { now: Date }) {
  const { exams, courses, sessions, tasks, contexts, blocks, activeTerm } = useData();
  const from = useMemo(() => parseISO(todayISO()), []);
  const to = useMemo(() => addDaysDate(from, 1), [from]);
  const { events } = useTimetable(from, to);
  const next = events.find((e) => !e.allDay && e.end > now);
  const soon = exams
    .filter((e) => e.date >= todayISO())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 2);
  const days = streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days;
  const termLeft = activeTerm?.end_date ? daysUntil(activeTerm.end_date) : 0;
  const inDays = (n: number) => (n === 0 ? t("Today") : n === 1 ? t("Tomorrow") : t("{n} days", { n }));

  const cards: { key: string; href: string; icon: React.ReactNode; big: string; small: string }[] = [];
  if (next)
    cards.push({
      key: "class",
      href: "/timetable",
      icon: <GraduationCap size={15} />,
      big: next.start <= now ? t("Until {time}", { time: hhmm(next.end) }) : hhmm(next.start),
      small: [next.title, next.location].filter(Boolean).join(" · "),
    });
  for (const e of soon)
    cards.push({
      key: e.id,
      href: "/exams",
      icon: <CalendarCheck size={15} />,
      big: inDays(daysUntil(e.date)),
      small: e.title || courses.find((c) => c.id === e.course_id)?.name || t("Exam"),
    });
  if (days > 0)
    cards.push({
      key: "streak",
      href: "/stats",
      icon: <Flame size={15} />,
      big: days === 1 ? t("1 day") : t("{days} days", { days }),
      small: t("Study streak"),
    });
  if (termLeft > 0)
    cards.push({
      key: "term",
      href: "/courses",
      icon: <Hourglass size={15} />,
      big: inDays(termLeft),
      small: t("left in {name}", { name: activeTerm!.name }),
    });
  if (!cards.length) return null;
  return (
    <div className="no-bar -mx-4 mb-5 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1">
      {cards.map((c) => (
        <Link key={c.key} href={c.href} className="card press w-36 shrink-0 snap-start px-3.5 py-3">
          <span className="text-accent">{c.icon}</span>
          <div className="app-title mt-1.5 truncate text-lg leading-tight font-semibold tabular-nums">{c.big}</div>
          <div className="truncate text-xs text-muted">{c.small}</div>
        </Link>
      ))}
    </div>
  );
}

function AddRow({ label }: { label: string }) {
  return (
    <button
      className="flex min-h-12 w-full items-center gap-3 px-4 text-left font-medium text-accent active:bg-hover"
      onClick={() => window.dispatchEvent(new Event(QUICK_ADD_EVENT))}
    >
      <Plus size={19} strokeWidth={2.4} /> {label}
    </button>
  );
}

function TodayList() {
  const { profile } = useData();
  const { groups, all } = useDayItems(todayISO());
  const { open, sheet } = useTaskSheet();
  const progress = useDayProgressItems(all);
  const done = all.filter(isItemDone).length;
  // The exam plan and the week plan are both just "planned" here.
  const lists = [
    { id: "overdue", label: t("Overdue"), items: groups.find((g) => g.id === "overdue")!.items },
    {
      id: "planned",
      label: t("Planned"),
      items: groups.filter((g) => g.id === "planned" || g.id === "exam").flatMap((g) => g.items),
    },
    { id: "due", label: t("Due soon"), items: groups.find((g) => g.id === "due")!.items },
  ].filter((g) => g.items.length);
  return (
    <div>
      {all.length > 0 && (
        <div className="card mb-3 px-4 py-3">
          <DayProgress
            items={progress}
            style={profile?.day_progress ?? "segments"}
            grass={!profile?.day_grass || profile.day_grass === "off" ? "green" : profile.day_grass}
            grassOn={!profile?.day_grass_off && profile?.day_grass !== "off"}
            animal={profile?.day_animal ?? "bunny"}
          />
          <div className="mt-1 text-xs text-muted">
            {done === all.length ? t("All done for today. Nice work.") : t("{v} to go", { v: all.length - done })}
          </div>
        </div>
      )}
      {lists.map((g, i) => (
        <div key={g.id}>
          {/* One list needs no name. */}
          {lists.length > 1 && (
            <h2
              className={`mb-1.5 px-1 text-sm font-semibold ${i ? "mt-4" : ""} ${g.id === "overdue" ? "text-[var(--st-todo-fg)]" : "text-muted"}`}
            >
              {g.label}
            </h2>
          )}
          <RowCard>
            {g.items.map((it) => (
              <ItemRow key={it.kind === "block" ? it.block.id : it.task.id} item={it} onTask={open} />
            ))}
          </RowCard>
        </div>
      ))}
      <RowCard className="mt-3">
        <AddRow label={all.length ? t("Add something") : t("Nothing planned yet. Add something")} />
      </RowCard>
      {sheet}
    </div>
  );
}

/** Every open task, by when it's due. */
function TaskList() {
  const { tasks } = useData();
  const { open, sheet } = useTaskSheet();
  const [showDone, setShowDone] = useState(false);
  const byDue = (a: Task, b: Task) =>
    (a.due_date ?? "").localeCompare(b.due_date ?? "") ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    a.created_at.localeCompare(b.created_at);
  const left = tasks.filter((x) => x.status !== "done").sort(byDue);
  const done = tasks
    .filter((x) => x.status === "done")
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const tone = (x: Task) => (x.due_date ? dueInfo(x.due_date).tone : null);
  const groups = [
    { label: t("Overdue"), items: left.filter((x) => tone(x) === "overdue") },
    { label: t("Today"), items: left.filter((x) => tone(x) === "today") },
    { label: t("This week"), items: left.filter((x) => tone(x) === "tomorrow" || tone(x) === "soon") },
    { label: t("Later"), items: left.filter((x) => tone(x) === "later") },
    { label: t("No date"), items: left.filter((x) => !x.due_date) },
  ].filter((g) => g.items.length);
  return (
    <div>
      <RowCard>
        <AddRow label={t("New task")} />
      </RowCard>
      {groups.map((g) => (
        <div key={g.label} className="mt-4">
          <h2 className="mb-1.5 px-1 text-sm font-semibold text-muted">
            {g.label} <span className="font-normal opacity-70">{g.items.length}</span>
          </h2>
          <RowCard>
            {g.items.map((x) => (
              <TaskRow key={x.id} task={x} onOpen={() => open(x.id)} />
            ))}
          </RowCard>
        </div>
      ))}
      {done.length > 0 && (
        <button
          className="mt-4 w-full py-2 text-center text-sm font-medium text-muted"
          onClick={() => setShowDone(!showDone)}
        >
          {showDone ? t("Hide done") : t("Show done ({doneCount})", { doneCount: done.length })}
        </button>
      )}
      {showDone && (
        <RowCard className="mt-1">
          {done.slice(0, 50).map((x) => (
            <TaskRow key={x.id} task={x} onOpen={() => open(x.id)} />
          ))}
        </RowCard>
      )}
      {sheet}
    </div>
  );
}

/** The widgets from your dashboard, all areas under each other. */
function Widgets() {
  const { profile } = useData();
  return (
    <WidgetBoard>
      <div className="flex flex-col gap-4">
        {profile?.top_bar && <WidgetZone zone="top" />}
        {profile?.left_bar && <WidgetZone zone="left" />}
        <WidgetZone zone="right" />
        {profile?.bottom_bar && <WidgetZone zone="bottom" />}
      </div>
    </WidgetBoard>
  );
}
