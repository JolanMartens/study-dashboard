"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import {
  ArrowRight,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Mountain as MountainIcon,
  Settings2,
  Trash2,
} from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { DEFAULT_SLOTS, addDays } from "@/lib/plan";
import { tagBg, tagFg } from "@/lib/constants";
import type { PlanBlock, Task } from "@/lib/types";
import { Popover } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Mountain, MountainStrip } from "@/components/day/Mountain";
import {
  AddBlock,
  CalendarGrid,
  DayModal,
  PlanKindProvider,
  blockLabel,
  celebrate,
  isWeekBlock,
  mondayOf,
} from "@/components/planner/PlanGrid";
import { WidgetBoard, WidgetZone } from "@/components/widgets/Sidebar";

const longDay = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export default function MyDayPage() {
  const { profile } = useData();
  const [tab, setTab] = useState<"day" | "planner">("day");
  const sidebar = profile?.day_sidebar ?? "dashboard";

  return (
    <WidgetBoard>
      <div className="flex flex-col gap-8 xl:flex-row">
        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="page-title text-3xl font-bold">My Day</h1>
            <div className="flex rounded-lg bg-hover p-0.5 text-sm font-medium" role="tablist">
              {(
                [
                  ["day", "Today"],
                  ["planner", "Planner"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`rounded-md px-3 py-1 ${tab === id ? "bg-surface shadow-sm" : "text-muted hover:text-text"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="ml-auto">
              <DaySettings />
            </div>
          </div>
          <PlanKindProvider value="week">{tab === "day" ? <Today /> : <WeekPlanner />}</PlanKindProvider>
        </div>
        {sidebar !== "none" && (
          <aside className="w-full shrink-0 xl:w-[340px]">
            <WidgetZone zone={sidebar === "own" ? "day" : "right"} />
          </aside>
        )}
      </div>
    </WidgetBoard>
  );
}

// ---------------------------------------------------------------------
// Today: one checklist from the week planner, the exam planner and tasks
// ---------------------------------------------------------------------

type Item = { kind: "block"; block: PlanBlock; source: "planned" | "exam" } | { kind: "task"; task: Task };

function Today() {
  const { blocks, tasks, profile, update } = useData();
  const [date, setDate] = useState(todayISO);
  const [whole, setWhole] = useState(false);
  const today = todayISO();
  const ahead = profile?.day_tasks ?? 1;

  // Roll unfinished week planner blocks from the last two weeks over to today (if turned on).
  const rolled = useRef(false);
  useEffect(() => {
    if (rolled.current || !profile?.day_rollover) return;
    rolled.current = true;
    const since = addDays(today, -14);
    blocks
      .filter((b) => isWeekBlock(b) && !b.done && b.date < today && b.date >= since)
      .forEach((b) => update("blocks", b.id, { date: today }));
  }, [profile?.day_rollover, blocks, today, update]);

  const groups = useMemo(() => {
    const onDay = blocks.filter((b) => b.date === date).sort((a, b) => a.slot - b.slot || a.sort - b.sort);
    const planned: Item[] = onDay.filter(isWeekBlock).map((b) => ({ kind: "block", block: b, source: "planned" }));
    const exam: Item[] = onDay.filter((b) => !isWeekBlock(b)).map((b) => ({ kind: "block", block: b, source: "exam" }));
    const due: Item[] =
      ahead < 0
        ? []
        : tasks
            .filter((t) => t.due_date && t.due_date <= addDays(date, ahead))
            // Done tasks stay on the day they were finished, open ones until they're done.
            .filter((t) =>
              t.status === "done"
                ? !!t.completed_at && todayISO(new Date(t.completed_at)) === date
                : date === today || t.due_date! >= date,
            )
            .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
            .map((t) => ({ kind: "task", task: t }));
    return [
      { id: "planned", label: "Planned", hint: "From your week planner and added here", items: planned },
      { id: "exam", label: "Exam plan", hint: "From the study plan on the Exams page", items: exam },
      { id: "due", label: "Due soon", hint: "Tasks and to-dos with a due date", items: due },
    ];
  }, [blocks, tasks, date, ahead, today]);

  const all = groups.flatMap((g) => g.items);
  const isDone = (i: Item) => (i.kind === "block" ? i.block.done : i.task.status === "done");
  const done = all.filter(isDone).length;

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} title="Previous day">
          <ChevronLeft size={16} />
        </button>
        <h2 className="text-lg font-semibold">{date === today ? "Today" : longDay(date)}</h2>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} title="Next day">
          <ChevronRight size={16} />
        </button>
        {date !== today && (
          <button className="btn py-0.5 text-xs" onClick={() => setDate(today)}>
            Back to today
          </button>
        )}
        <span className="ml-auto text-sm text-muted">{date === today && longDay(date)}</span>
      </div>

      <div className="card mb-6 p-3">
        {profile?.day_view === "strip" ? (
          <MountainStrip done={done} total={all.length} />
        ) : (
          <div className="relative">
            <Mountain day={date} done={done} total={all.length} clouds={profile?.day_clouds !== false} whole={whole} />
            <button
              className="absolute top-2 right-2 rounded-md bg-surface/80 p-1 text-muted backdrop-blur hover:text-text"
              onClick={() => setWhole((w) => !w)}
              title={whole ? "Follow the climber" : "See the whole mountain"}
            >
              {whole ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>
        )}
        <div className="mt-2 flex items-center gap-2 px-1 text-sm">
          <span className="font-medium">
            {all.length === 0
              ? "Nothing planned yet"
              : done === all.length
                ? "All done. Enjoy the view."
                : `${done} of ${all.length} done`}
          </span>
          {all.length > 0 && done < all.length && <span className="text-muted">· {all.length - done} to go</span>}
        </div>
      </div>

      <div className="flex flex-col gap-5">
        {groups.map(
          (g) =>
            (g.items.length > 0 || g.id === "planned") && (
              <section key={g.id}>
                <div className="mb-1.5 flex items-baseline gap-2">
                  <h3 className="text-sm font-semibold">{g.label}</h3>
                  <span className="text-xs text-muted">{g.hint}</span>
                  {g.id === "exam" && (
                    <Link href="/exams" className="ml-auto text-xs text-muted hover:text-text">
                      Exams
                    </Link>
                  )}
                </div>
                <div className="card divide-y divide-line">
                  {g.items.map((it) => (
                    <Row key={it.kind === "block" ? it.block.id : it.task.id} item={it} date={date} />
                  ))}
                  {g.id === "planned" && (
                    <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted">
                      <AddBlock date={date} slot={0} labeled />
                      <span>a chapter, lesson or anything else</span>
                    </div>
                  )}
                </div>
              </section>
            ),
        )}
        {ahead >= 0 && !groups[2].items.length && (
          <p className="text-xs text-muted">
            Tasks show up here{" "}
            {ahead === 0 ? "on the day they're due" : `${ahead} ${ahead === 1 ? "day" : "days"} before they're due`}.
            Change it in My Day settings.
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ item, date }: { item: Item; date: string }) {
  const { courses, chapters, lessons, profile, toggleBlockDone, setTaskStatus, update, remove } = useData();
  const slots = profile?.plan_slots?.length ? profile.plan_slots : DEFAULT_SLOTS;

  if (item.kind === "task") {
    const t = item.task;
    const course = courses.find((c) => c.id === t.course_id);
    const done = t.status === "done";
    const due = t.due_date!;
    const late = !done && due < date;
    return (
      <div className="group flex items-center gap-3 px-3 py-2 text-sm">
        <Tick done={done} onClick={() => setTaskStatus(t, done ? "todo" : "done")} />
        <span className={`min-w-0 flex-1 truncate ${done ? "text-muted line-through" : ""}`}>{t.title}</span>
        {course && <CourseTag course={course} />}
        <span className={`shrink-0 text-xs ${late ? "font-semibold text-[var(--st-todo-fg)]" : "text-muted"}`}>
          {done
            ? "Done"
            : due === date
              ? "Due today"
              : due < date
                ? "Overdue"
                : due === addDays(date, 1)
                  ? "Tomorrow"
                  : shortDate(due)}
        </span>
      </div>
    );
  }

  const b = item.block;
  const course = courses.find((c) => c.id === b.course_id);
  const chapter = chapters.find((c) => c.id === b.chapter_id);
  const lesson = lessons.find((l) => l.id === b.lesson_id);
  return (
    <div className="group flex items-center gap-3 px-3 py-2 text-sm">
      <Tick done={b.done} onClick={(el) => celebrate(toggleBlockDone(b), el)} />
      <span className={`min-w-0 flex-1 truncate ${b.done ? "text-muted line-through" : ""}`}>
        {b.kind === "review" && <span className="text-muted">Review: </span>}
        {blockLabel(b, course, chapter, lesson)}
      </span>
      {course && b.kind !== "custom" && <CourseTag course={course} />}
      {slots.length > 1 && (
        <span className="shrink-0 text-xs text-muted">{slots[Math.min(b.slot, slots.length - 1)]}</span>
      )}
      {!b.done && (
        <button
          className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100"
          title="Move to tomorrow"
          onClick={() => update("blocks", b.id, { date: addDays(b.date, 1) })}
        >
          <ArrowRight size={14} />
        </button>
      )}
      <button
        className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100"
        title="Remove from the plan"
        onClick={() => remove("blocks", b.id)}
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

function Tick({ done, onClick }: { done: boolean; onClick: (el: HTMLElement) => void }) {
  return (
    <button
      onClick={(e) => onClick(e.currentTarget)}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
        done ? "border-[var(--st-ready)] bg-[var(--st-ready)] text-white" : "border-line hover:border-accent"
      }`}
      aria-pressed={done}
      title={done ? "Mark as not done" : "Mark as done"}
    >
      {done && <Check size={12} strokeWidth={3} />}
    </button>
  );
}

function CourseTag({ course }: { course: { icon: string; name: string; color: Parameters<typeof tagBg>[0] } }) {
  return (
    <span
      className="tag hidden max-w-[40%] shrink-0 truncate sm:inline-flex"
      style={{ background: tagBg(course.color), color: tagFg(course.color) }}
    >
      <Icon value={course.icon} size={12} />
      <span className="truncate">{course.name}</span>
    </span>
  );
}

const shortDate = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

// ---------------------------------------------------------------------
// Week planner: like the exam planner, all year round
// ---------------------------------------------------------------------

function WeekPlanner() {
  const { profile, setProfile, blocks, update } = useData();
  const view = profile?.week_view ?? "week";
  const slots = profile?.plan_slots?.length ? profile.plan_slots : DEFAULT_SLOTS;
  const [anchor, setAnchor] = useState(todayISO);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const { days, from, label } = useMemo(() => {
    if (view === "week") {
      const m = mondayOf(anchor);
      const d = Array.from({ length: 7 }, (_, i) => addDays(m, i));
      return { days: d, from: m, label: `${shortDate(d[0])} – ${shortDate(d[6])}` };
    }
    const first = anchor.slice(0, 8) + "01";
    const next = new Date(first + "T12:00");
    next.setMonth(next.getMonth() + 1);
    const last = addDays(todayISO(next), -1);
    const d: string[] = [];
    for (let x = first; x <= last; x = addDays(x, 1)) d.push(x);
    return {
      days: d,
      from: first,
      label: new Date(first + "T12:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    };
  }, [view, anchor]);

  const step = (dir: number) => {
    if (view === "week") return setAnchor(addDays(anchor, 7 * dir));
    const d = new Date(anchor.slice(0, 8) + "01T12:00");
    d.setMonth(d.getMonth() + dir);
    setAnchor(todayISO(d));
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over) return;
    const [, date, slot] = String(e.over.id).split("|");
    const b = blocks.find((x) => x.id === e.active.id);
    if (!b) return;
    // The month view has one box per day, so a block keeps its part of the day there.
    if (view === "month") {
      if (b.date !== date) update("blocks", b.id, { date });
    } else if (b.date !== date || Math.min(b.slot, slots.length - 1) !== Number(slot))
      update("blocks", b.id, { date, slot: Number(slot) });
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn px-2" onClick={() => step(-1)} title="Earlier">
          <ChevronLeft size={15} />
        </button>
        <button className="btn" onClick={() => setAnchor(todayISO())}>
          {view === "week" ? "This week" : "This month"}
        </button>
        <button className="btn px-2" onClick={() => step(1)} title="Later">
          <ChevronRight size={15} />
        </button>
        <span className="font-semibold">{label}</span>
        <div className="ml-auto flex rounded-lg bg-hover p-0.5 text-sm">
          {(["week", "month"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setProfile({ week_view: v })}
              className={`rounded-md px-3 py-1 capitalize ${view === v ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-sm text-muted">
        Plan the chapters and lessons you want to keep up with during the year. Drag blocks to move them; today&apos;s
        blocks show up in Today together with your exam plan. Exams show here too.
      </p>
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <CalendarGrid days={days} from={from} slots={view === "month" ? ["Day"] : slots} onOpen={setOpenDay} />
      </DndContext>
      {openDay && <DayModal date={openDay} slots={slots} onDate={setOpenDay} onClose={() => setOpenDay(null)} />}
    </section>
  );
}

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------

function DaySettings() {
  const { profile, setProfile } = useData();
  const ahead = profile?.day_tasks ?? 1;
  const choice = (label: string, active: boolean, onClick: () => void) => (
    <button
      key={label}
      onClick={onClick}
      className={`h-8 rounded-md border px-2 text-xs ${active ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
      aria-pressed={active}
    >
      {label}
    </button>
  );
  return (
    <Popover
      width={320}
      align="right"
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle}>
          <Settings2 size={14} /> My Day settings
        </button>
      )}
    >
      {() => (
        <div className="p-3 text-sm">
          <div className="mb-1 text-xs font-medium text-muted">Tasks with a due date</div>
          <div className="mb-1 flex flex-wrap gap-1">
            {choice("Don't show", ahead < 0, () => setProfile({ day_tasks: -1 }))}
            {choice("On the day", ahead === 0, () => setProfile({ day_tasks: 0 }))}
            {[1, 2, 3, 7].map((n) =>
              choice(`${n} ${n === 1 ? "day" : "days"} before`, ahead === n, () => setProfile({ day_tasks: n })),
            )}
          </div>
          <p className="mb-3 text-xs text-muted">Overdue tasks stay on Today until you tick them off.</p>

          <label className="flex items-start gap-2 py-1">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={!!profile?.day_rollover}
              onChange={(e) => setProfile({ day_rollover: e.target.checked })}
            />
            <span>
              Move unfinished planned blocks to today
              <span className="block text-xs text-muted">From the week planner, up to two weeks back</span>
            </span>
          </label>

          <div className="mt-3 mb-1 flex items-center gap-1 text-xs font-medium text-muted">
            <MountainIcon size={12} /> Progress
          </div>
          <div className="mb-1 flex gap-1">
            {choice("Mountain", profile?.day_view !== "strip", () => setProfile({ day_view: "mountain" }))}
            {choice("Thin strip", profile?.day_view === "strip", () => setProfile({ day_view: "strip" }))}
          </div>
          <label className="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              checked={profile?.day_clouds !== false}
              onChange={(e) => setProfile({ day_clouds: e.target.checked })}
            />
            Drifting clouds
          </label>

          <div className="mt-3 mb-1 flex items-center gap-1 text-xs font-medium text-muted">
            <CalendarRange size={12} /> Sidebar
          </div>
          <div className="flex flex-wrap gap-1">
            {choice("Same as dashboard", (profile?.day_sidebar ?? "dashboard") === "dashboard", () =>
              setProfile({ day_sidebar: "dashboard" }),
            )}
            {choice("Its own widgets", profile?.day_sidebar === "own", () => setProfile({ day_sidebar: "own" }))}
            {choice("None", profile?.day_sidebar === "none", () => setProfile({ day_sidebar: "none" }))}
          </div>
          <p className="mt-1 text-xs text-muted">
            With its own widgets, use &quot;Add widget&quot; in the My Day sidebar. Day parts and rest days are shared
            with Plan settings on the Exams page.
          </p>
        </div>
      )}
    </Popover>
  );
}
