"use client";

import { clickHashTarget, useHashOpen } from "@/lib/useHashOpen";
import { useDragSensors } from "@/components/dragSensors";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DndContext, DragOverlay, type DragEndEvent } from "@dnd-kit/core";
import {
  ArrowRight,
  CalendarCheck,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Activity,
  Settings2,
  Pencil,
  Pin,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
  Clock,
} from "lucide-react";
import { PlayButton } from "@/components/focus/PlayButton";
import { useData } from "@/lib/data";
import type { PlanBlock } from "@/lib/types";
import { todayISO } from "@/lib/dates";
import { addDays, slotsFor } from "@/lib/plan";
import { tagBg, tagFg } from "@/lib/constants";
import { Help, Popover, SettingTitle } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { DayProgress, PROGRESS_STYLES, type ProgressItem } from "@/components/day/DayProgress";
import { ANIMALS } from "@/components/day/Bunny";
import { SlotEditor } from "@/components/planner/SlotEditor";
import { LESSON_DRAG, SPORT_DRAG, TASK_DRAG, ToPlan, ToPlanCard, useToPlanEntry } from "@/components/day/ToPlan";
import {
  DEFAULT_SPORT_ICON,
  EstBadge,
  EstPicker,
  SportDialog,
  sportColor,
  useShowEst,
} from "@/components/planner/SportDialog";
import { formatEst } from "@/lib/stats";
import { useFestive } from "@/components/festive/Festive";
import { isItemDone, useDayItems, type DayItem } from "@/components/day/useDayItems";
import {
  AddBlock,
  CalDensitySwitch,
  CalendarGrid,
  DayModal,
  ExamOverlayProvider,
  PlanKindProvider,
  blockLabel,
  celebrate,
  isWeekBlock,
  mondayOf,
  useCalDensity,
} from "@/components/planner/PlanGrid";
import { WidgetBoard, WidgetZone } from "@/components/widgets/Sidebar";

const longDay = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export default function MyDayPage() {
  const { profile, setProfile } = useData();
  const pinned = profile?.day_tab_pin ?? null;
  const [tab, setTab] = useState<"day" | "planner">(pinned ?? "day");
  const sidebar = profile?.day_sidebar ?? "dashboard";

  return (
    <WidgetBoard>
      <div className="flex flex-col gap-8 xl:flex-row">
        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="page-title text-3xl font-bold">My Day</h1>
            <div className="flex rounded-lg bg-hover p-0.5 text-sm font-medium" role="tablist" data-tour="day-tabs">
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
              <button
                onClick={() => setProfile({ day_tab_pin: pinned === tab ? null : tab })}
                className={`ml-0.5 flex items-center rounded-md px-1.5 ${pinned ? "text-accent" : "text-muted hover:text-text"}`}
                title={
                  pinned === tab
                    ? `My Day always opens on ${tab === "day" ? "Today" : "Planner"}. Click to unpin.`
                    : `Always open My Day on ${tab === "day" ? "Today" : "Planner"}`
                }
                aria-pressed={pinned === tab}
              >
                {pinned === tab ? <Pin size={13} className="fill-current" /> : <Pin size={13} />}
              </button>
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

type Item = DayItem;

function Today() {
  const { blocks, courses, profile, update } = useData();
  const [date, setDate] = useState(todayISO);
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

  const { groups, all } = useDayItems(date);
  const festive = useFestive();
  const isDone = isItemDone;
  // Estimated time still to go today (sport separate: it isn't study time).
  const openBlocks = all.flatMap((i) => (i.kind === "block" && !i.block.done ? [i.block] : []));
  const estStudy = openBlocks.filter((b) => b.kind !== "sport").reduce((a, b) => a + (b.est ?? 0), 0);
  const estSport = openBlocks.filter((b) => b.kind === "sport").reduce((a, b) => a + (b.est ?? 0), 0);
  const done = all.filter(isDone).length;
  const progressItems: ProgressItem[] = all.map((i) => {
    const courseId = i.kind === "block" ? i.block.course_id : i.task.course_id;
    const course = courses.find((c) => c.id === courseId);
    return {
      id: i.kind === "block" ? i.block.id : i.task.id,
      done: isDone(i),
      color: i.kind === "block" && i.block.kind === "sport" ? sportColor(i.block.icon) : (course?.color ?? null),
      label: i.kind === "block" && i.block.kind === "sport" ? i.block.text || "Sport" : course?.name,
    };
  });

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

      <div className="card mb-6 px-4 py-3" data-tour="day-progress">
        <DayProgress
          items={progressItems}
          style={profile?.day_progress ?? "segments"}
          grass={!profile?.day_grass || profile.day_grass === "off" ? "green" : profile.day_grass}
          grassOn={!profile?.day_grass_off && profile?.day_grass !== "off"}
          animal={profile?.day_animal ?? "bunny"}
        />
        <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted">
          <span>
            {all.length === 0
              ? `Nothing planned yet. Add something below or plan ahead in the Planner.${festive ? " ☃️" : ""}`
              : done === all.length
                ? festive
                  ? "All done for today 🎁 Time for hot chocolate ☕"
                  : "All done for today. Nice work."
                : `${all.length - done} to go`}
          </span>
          {profile?.plan_est !== false && (estStudy > 0 || estSport > 0) && (
            <span className="flex items-center gap-1" title="Estimated time for what's left">
              <Clock size={11} />
              {estStudy > 0 && `~${formatEst(estStudy)} of study left`}
              {estStudy > 0 && estSport > 0 && " · "}
              {estSport > 0 && `${formatEst(estSport)} sport`}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5" data-tour="day-list">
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
                      <span>a chapter, lesson, sport or anything else</span>
                    </div>
                  )}
                </div>
              </section>
            ),
        )}
        {ahead >= 0 && !groups.some((g) => g.id === "due" && g.items.length) && (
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
  const { courses, profile, setTaskStatus } = useData();
  const slots = slotsFor(profile, item.kind === "block" && item.source === "planned" ? "week" : "exam");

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
        {!done && (
          <PlayButton
            link={{
              itemId: t.id,
              courseId: t.course_id ?? null,
              label: course ? `${course.name} · ${t.title}` : t.title,
            }}
          />
        )}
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

  return <BlockRow block={item.block} slots={slots} late={item.block.date < date} />;
}

function BlockRow({ block: b, slots, late }: { block: PlanBlock; slots: string[]; late?: boolean }) {
  const { courses, chapters, lessons, toggleBlockDone, update, remove } = useData();
  const [editing, setEditing] = useState(false);
  const showEst = useShowEst();
  const course = courses.find((c) => c.id === b.course_id);
  const chapter = chapters.find((c) => c.id === b.chapter_id);
  const lesson = lessons.find((l) => l.id === b.lesson_id);
  const sport = b.kind === "sport";
  return (
    <div className="group flex items-center gap-3 px-3 py-2 text-sm">
      <Tick done={b.done} onClick={(el) => celebrate(toggleBlockDone(b), el)} />
      {sport && <Icon value={b.icon || DEFAULT_SPORT_ICON} size={16} />}
      <span className={`min-w-0 flex-1 truncate ${b.done ? "text-muted line-through" : ""}`}>
        {b.kind === "review" && <span className="text-muted">Review: </span>}
        {blockLabel(b, course, chapter, lesson)}
        {sport && b.note && <span className="ml-2 text-xs text-muted no-underline">{b.note}</span>}
      </span>
      {sport && (
        <span
          className="tag hidden shrink-0 sm:inline-flex"
          style={{ background: tagBg(sportColor(b.icon)), color: tagFg(sportColor(b.icon)) }}
          title="Sport never counts toward your study stats"
        >
          Sport
        </span>
      )}
      {course && b.kind !== "custom" && !sport && <CourseTag course={course} />}
      {!sport && !b.done && (b.date === todayISO() || late) && (
        <PlayButton
          link={{
            itemId: b.id,
            courseId: b.kind === "custom" ? null : (b.course_id ?? null),
            chapterId: b.chapter_id ?? null,
            lessonId: b.lesson_id ?? null,
            label:
              (course && b.kind !== "custom" ? `${course.name} · ` : "") +
              (b.kind === "review" ? "Review: " : "") +
              blockLabel(b, course, chapter, lesson),
          }}
        />
      )}
      {showEst && (
        <Popover
          width={300}
          align="right"
          trigger={({ toggle }) =>
            b.est != null ? (
              <button onClick={toggle} className="rounded px-1 text-xs text-muted hover:bg-hover hover:text-text">
                <EstBadge minutes={b.est} />
              </button>
            ) : (
              <button
                onClick={toggle}
                className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100"
                title="How long will it take?"
              >
                <Clock size={13} />
              </button>
            )
          }
        >
          {() => (
            <div className="p-2 text-sm">
              <div className="mb-1.5 font-medium">Estimated time</div>
              <EstPicker value={b.est} onChange={(est) => update("blocks", b.id, { est })} />
            </div>
          )}
        </Popover>
      )}
      {sport && (
        <button
          className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100"
          title="Edit"
          onClick={() => setEditing(true)}
        >
          <Pencil size={13} />
        </button>
      )}
      {editing && <SportDialog date={b.date} slot={b.slot} block={b} onClose={() => setEditing(false)} />}
      {late ? (
        <span
          className={`shrink-0 text-xs ${b.done ? "text-muted" : "font-semibold text-[var(--st-todo-fg)]"}`}
          title={`Planned for ${longDay(b.date)}`}
        >
          {b.date === addDays(todayISO(), -1) ? "Yesterday" : shortDate(b.date)}
        </span>
      ) : (
        slots.length > 1 && (
          <span className="shrink-0 text-xs text-muted">{slots[Math.min(b.slot, slots.length - 1)]}</span>
        )
      )}
      {!b.done && (
        <button
          className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100"
          title={late ? "Move to today" : "Move to tomorrow"}
          onClick={() => update("blocks", b.id, { date: late ? todayISO() : addDays(b.date, 1) })}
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
  const { profile, setProfile, blocks, update, insert, lessons, tasks, contexts } = useData();
  const [sportAt, setSportAt] = useState<{ date: string; slot: number } | null>(null);
  const view = profile?.week_view ?? "week";
  const [density] = useCalDensity("week");
  const [dragging, setDragging] = useState<string | null>(null);
  const lifted = useToPlanEntry(dragging);
  // Off until you open it; remembered with your settings.
  const panel = !!profile?.day_toplan;
  const setPanel = (on: boolean) => setProfile({ day_toplan: on });
  // Off until you turn it on; remembered with your settings.
  const examPlan = !!profile?.week_exam_plan;
  const slots = slotsFor(profile, "week");
  const [anchor, setAnchor] = useState(todayISO);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const sensors = useDragSensors(5);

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
    setDragging(null);
    if (!e.over) return;
    const [, date, slot] = String(e.over.id).split("|");
    const id = String(e.active.id);
    // From the To plan panel: make a new block on that day.
    const base = {
      date,
      slot: view === "month" ? 0 : Number(slot),
      done: false,
      plan: "week" as const,
      chapter_id: null,
    };
    if (id.startsWith(LESSON_DRAG)) {
      const l = lessons.find((x) => x.id === id.slice(LESSON_DRAG.length));
      if (l) insert("blocks", { ...base, kind: "study", course_id: l.course_id, lesson_id: l.id });
      return;
    }
    if (id === SPORT_DRAG) {
      setSportAt({ date, slot: base.slot });
      return;
    }
    if (id.startsWith(TASK_DRAG)) {
      const t = tasks.find((x) => x.id === id.slice(TASK_DRAG.length));
      // A task in a Sport / exercise context becomes a sport block (kept out of your study stats).
      const sportCtx = t && contexts.find((c) => c.id === t.context_id && c.type === "sport");
      if (t)
        insert("blocks", {
          ...base,
          kind: sportCtx ? "sport" : "custom",
          text: t.title,
          course_id: t.course_id ?? null,
          task_id: t.id,
          ...(sportCtx && { icon: sportCtx.icon }),
        });
      return;
    }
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
        <Help more="Today's blocks show up in Today together with your exam plan. Exams show here too. Turn on Exam plan to see the blocks from your study plan on the Exams page here as well: they have a dashed edge and stay where the exam planner put them.">
          Plan the chapters, lessons, tasks and sport you want to get to this week. Drag blocks to move them.
        </Help>
        <div className="ml-auto flex items-center gap-2">
          <button
            className={`btn whitespace-nowrap ${examPlan ? "text-accent" : ""}`}
            style={examPlan ? { borderStyle: "dashed", borderColor: "var(--accent)" } : undefined}
            onClick={() => setProfile({ week_exam_plan: !examPlan })}
            aria-pressed={examPlan}
            title={
              examPlan
                ? "Hide the blocks from your exam plan"
                : "Also show the blocks from your exam plan (Exams page), with a dashed edge"
            }
          >
            <CalendarCheck size={14} /> Exam plan
          </button>
          <CalDensitySwitch kind="week" />
          <div className="flex rounded-lg bg-hover p-0.5 text-sm">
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
          {/* Open, the button is a folder tab sticking up from the To plan panel below it. */}
          <button
            className={`relative flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-sm font-medium ${
              panel ? "rounded-lg text-accent lg:rounded-b-none" : "btn"
            }`}
            style={panel ? { background: "var(--toplan-tint)" } : undefined}
            onClick={() => setPanel(!panel)}
            aria-pressed={panel}
            aria-expanded={panel}
            title={
              panel
                ? "Hide the To plan panel"
                : "Show lessons you're behind on and open tasks, to drag onto the planner"
            }
          >
            {panel ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />} To plan
            {panel && (
              <span
                className="absolute inset-x-0 top-full hidden h-3 lg:block"
                style={{ background: "var(--toplan-tint)" }}
                aria-hidden
              />
            )}
          </button>
        </div>
      </div>
      <ExamOverlayProvider value={examPlan}>
        <DndContext
          sensors={sensors}
          onDragStart={(e) => setDragging(String(e.active.id))}
          onDragCancel={() => setDragging(null)}
          onDragEnd={onDragEnd}
        >
          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="min-w-0 flex-1">
              <CalendarGrid
                days={days}
                from={from}
                slots={view === "month" ? ["Day"] : slots}
                onOpen={setOpenDay}
                density={density}
              />
            </div>
            {panel && (
              <div
                className="w-full shrink-0 rounded-xl p-2.5 lg:w-60 lg:rounded-tr-none"
                style={{ background: "var(--toplan-tint)" }}
              >
                <ToPlan />
              </div>
            )}
          </div>
          <DragOverlay dropAnimation={null}>{lifted && <ToPlanCard entry={lifted} lifted />}</DragOverlay>
        </DndContext>
        {openDay && <DayModal date={openDay} slots={slots} onDate={setOpenDay} onClose={() => setOpenDay(null)} />}
      </ExamOverlayProvider>
      {sportAt && <SportDialog date={sportAt.date} slot={sportAt.slot} onClose={() => setSportAt(null)} />}
    </section>
  );
}

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------

function DaySettings() {
  useHashOpen("settings", () => clickHashTarget("settings"));
  const { profile, setProfile } = useData();
  const ahead = profile?.day_tasks ?? 1;
  const animalStyle = profile?.day_progress === "bunny";
  const grass = profile?.day_grass;
  const colorChoice = grass === "theme" ? "theme" : grass?.startsWith("#") ? "custom" : "green";
  /** One setting per line: its name (with help) on the left, its dropdown or switch on the right. */
  const line = (title: React.ReactNode, control: React.ReactNode, help?: string, more?: React.ReactNode) => (
    <div className="flex min-h-8 items-center gap-3">
      <SettingTitle className="min-w-0 flex-1" help={help} more={more}>
        {title}
      </SettingTitle>
      <div className="flex w-40 shrink-0 justify-end">{control}</div>
    </div>
  );
  const select = <T extends string>(value: T, options: [T, string][], onChange: (v: T) => void) => (
    <select className="input w-40 py-1 text-sm" value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
  return (
    <Popover
      width={360}
      align="right"
      trigger={({ toggle }) => (
        <button
          className="btn"
          onClick={toggle}
          data-tour="day-settings"
          data-hash-open="settings"
          title="My Day settings"
          aria-label="My Day settings"
        >
          {/* Just the gear on phones, so it stays on the same line as the title. */}
          <Settings2 size={14} /> <span className="hidden sm:inline">My Day settings</span>
        </button>
      )}
    >
      {() => (
        <div className="flex flex-col gap-2 p-3 text-sm">
          {line(
            "Tasks with a due date",
            select(
              String(ahead),
              [
                ["-1", "Don't show"],
                ["0", "On the day"],
                ["1", "1 day before"],
                ["2", "2 days before"],
                ["3", "3 days before"],
                ["7", "7 days before"],
              ],
              (v) => setProfile({ day_tasks: Number(v) }),
            ),
            "When a task with a due date shows up on Today.",
            "Overdue tasks stay on Today until you tick them off, whatever you pick here.",
          )}
          {line(
            "Carry over unfinished blocks",
            <input
              type="checkbox"
              checked={!!profile?.day_rollover}
              onChange={(e) => setProfile({ day_rollover: e.target.checked })}
            />,
            "Blocks you planned on an earlier day but didn't tick off move to today.",
            "Only blocks from the week planner, up to two weeks back. Exam plan blocks stay on their own day.",
          )}

          <div className="mt-1 border-t border-line pt-2" />
          {line(
            <span className="flex items-center gap-1">
              <Activity size={12} /> Progress style
            </span>,
            select(
              profile?.day_progress ?? "segments",
              PROGRESS_STYLES.map((st) => [st.id, st.label]),
              (v) => setProfile({ day_progress: v }),
            ),
            "How the progress bar at the top of Today looks.",
            "Course colors splits the bar by course. With Animal, a bunny, dachshund, piggy or reindeer pulls the bar along as you tick things off. The fish swims through water instead.",
          )}
          {animalStyle &&
            line(
              "Animal",
              select(
                profile?.day_animal ?? "bunny",
                ANIMALS.map((a) => [a.id, a.label]),
                (v) => setProfile({ day_animal: v }),
              ),
              "Who pulls the bar along as you tick things off.",
            )}
          {animalStyle &&
            profile?.day_animal !== "fish" &&
            line(
              "Bar and grass color",
              <div className="flex items-center gap-1.5">
                {colorChoice === "custom" && (
                  <input
                    type="color"
                    className="h-7 w-7 cursor-pointer rounded border border-line bg-transparent"
                    value={grass!}
                    onChange={(e) => setProfile({ day_grass: e.target.value })}
                    aria-label="Your color"
                  />
                )}
                {select(
                  colorChoice,
                  [
                    ["green", "Green"],
                    ["theme", "Theme"],
                    ["custom", "Custom"],
                  ],
                  (v) => setProfile({ day_grass: v === "custom" ? (grass?.startsWith("#") ? grass : "#7c5cff") : v }),
                )}
              </div>,
              "The color of the bar your animal pulls and of its grass.",
            )}
          {animalStyle &&
            profile?.day_animal !== "fish" &&
            line(
              "Grass when you're done",
              <input
                type="checkbox"
                checked={!profile?.day_grass_off && profile?.day_grass !== "off"}
                onChange={(e) =>
                  setProfile({
                    day_grass_off: !e.target.checked,
                    ...(profile?.day_grass === "off" && { day_grass: "green" }),
                  })
                }
              />,
              "Your animal plays in the grass once everything is ticked off. Off keeps a plain full bar.",
            )}

          <div className="mt-1 border-t border-line pt-2" />
          {line(
            <span className="flex items-center gap-1">
              <CalendarRange size={12} /> Sidebar
            </span>,
            select(
              profile?.day_sidebar ?? "dashboard",
              [
                ["dashboard", "Same as dashboard"],
                ["own", "Its own widgets"],
                ["none", "None"],
              ],
              (v) => setProfile({ day_sidebar: v }),
            ),
            "Which widgets show next to My Day.",
            'With its own widgets, use "Add widget" in the My Day sidebar.',
          )}

          <div className="mt-1 border-t border-line pt-3">
            <SlotEditor slots={slotsFor(profile, "week")} onChange={(next) => setProfile({ week_slots: next })} />
          </div>
        </div>
      )}
    </Popover>
  );
}
