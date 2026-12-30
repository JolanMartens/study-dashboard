"use client";

import { WidgetTitle } from "./WidgetTitle";
import { useCallback, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Maximize2, Pencil } from "lucide-react";
import {
  PHASE_LABEL,
  StopwatchRing,
  TimerRing,
  useTimer,
  useTimerPaused,
  useTimerSettings,
} from "../focus/TimerProvider";
import { BreakQrButton } from "../focus/BreakQr";
import { ModeSwitch, TimerButtons, TimerCourse } from "../focus/TimerParts";
import { RoomTaskPicker } from "../social/RoomTask";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { tagFg } from "@/lib/constants";
import {
  dayISO,
  formatMinutes,
  isSportBlock,
  longestStreak,
  minutesOn,
  streak,
  studyTasks,
  weekStart,
} from "@/lib/stats";
import type { GoalMetric, Widget, WidgetConfigs } from "@/lib/types";
import { Icon } from "../Icon";
import { ColorPicker, Field, Modal } from "../ui";
import { dateLocale, t } from "@/lib/i18n";
import { testAlarm, useNotifyState } from "@/lib/alarm";

export function useWidgetConfig<T extends keyof WidgetConfigs>(widget: Widget) {
  const { update } = useData();
  const config = widget.config as WidgetConfigs[T];
  const set = (patch: Partial<WidgetConfigs[T]>) =>
    update("widgets", widget.id, {
      config: { ...config, ...patch },
    } as Partial<Widget>);
  return [config, set] as const;
}

// =====================================================================
// Focus timer (Pomodoro)
// =====================================================================

export function PomodoroWidget() {
  const { activeTerm, coursesForTerm, sessions, today } = useData();
  const { mode, state, rounds, setFocusMode, stopwatch, room } = useTimer();
  const paused = useTimerPaused();
  const courses = coursesForTerm(activeTerm);
  const todayMin = useMemo(() => (today ? minutesOn(sessions, today) : 0), [sessions, today]);
  const [editing, setEditing] = useState(false);
  return (
    <div className="card p-4">
      {editing && (
        <Modal title={t("Timer lengths")} onClose={() => setEditing(false)} width={420}>
          <PomodoroEditor compact />
          <div className="mt-4 flex justify-end">
            <button className="btn btn-primary" onClick={() => setEditing(false)}>
              {t("Done")}
            </button>
          </div>
        </Modal>
      )}
      <div className="mb-2 flex items-center justify-between gap-2">
        <ModeSwitch />
        <BreakQrButton className="icon-btn ml-auto h-6 w-6 shrink-0" />
        <button
          className="icon-btn ml-auto h-6 w-6 shrink-0 [button+&]:ml-0"
          onClick={() => setEditing(true)}
          title={t("Change the focus and break lengths")}
          aria-label={t("Change the focus and break lengths")}
        >
          <Pencil size={13} />
        </button>
        <span className="truncate text-xs text-muted">
          {room
            ? t("Study room · {v}{v2}", {
                v: mode === "stopwatch" ? t("free timer") : state.phase === "focus" ? t("focus") : t("break"),
                v2: paused ? t(" · paused") : "",
              })
            : mode === "stopwatch"
              ? stopwatch.running
                ? t("Studying freely")
                : stopwatch.elapsed
                  ? t("Paused")
                  : t("Counts up")
              : t("{v} · round {v2}/{rounds}", {
                  v: PHASE_LABEL[state.phase],
                  v2: (state.round % rounds) + (state.phase === "focus" ? 1 : 0) || rounds,
                  rounds: rounds,
                })}
        </span>
      </div>
      <div className="flex items-center gap-4">
        {mode === "stopwatch" ? <StopwatchRing /> : <TimerRing />}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {!room && <TimerCourse courses={courses} />}
          <TimerButtons />
          <button className="btn justify-center py-1 text-xs" onClick={() => setFocusMode(true)}>
            <Maximize2 size={13} /> {t("Focus mode")}
          </button>
        </div>
      </div>
      {/* Only yours: switching or completing never touches the room's timer. */}
      {room && (
        <div className="mt-3">
          <RoomTaskPicker plain showDone={false} />
        </div>
      )}
      {todayMin > 0 && (
        <div className="mt-2 text-center text-xs text-muted" title={t("Saved focus and stopwatch time today")}>
          {t("{formatMinutes} studied today", { formatMinutes: formatMinutes(todayMin) })}
        </div>
      )}
    </div>
  );
}

export function PomodoroEditor({ compact = false }: { widget?: Widget; compact?: boolean }) {
  const [cfg, set] = useTimerSettings();
  const num = (k: "focus" | "short" | "long" | "rounds", label: string, def: number, max: number) => (
    <Field label={label}>
      <NumberInput value={cfg[k] ?? def} min={1} max={max} onChange={(v) => set({ [k]: v })} />
    </Field>
  );
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {num("focus", t("Focus (minutes)"), 25, 180)}
        {num("short", t("Short break (minutes)"), 5, 60)}
        {num("long", t("Long break (minutes)"), 15, 90)}
        {num("rounds", t("Rounds before a long break"), 4, 12)}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.sound !== false} onChange={(e) => set({ sound: e.target.checked })} />
        {t("Play a loud alarm when time is up")}
      </label>
      <NotificationStatus onTry={() => testAlarm(cfg.sound !== false)} />
      {!compact && (
        <p className="mt-3 text-xs text-muted">
          {t(
            "These are the same as in Settings > Timer, and apply to every focus timer you have. Finished focus blocks are saved per course. They feed the streak, weekly study time and daily goal widgets. Press F anywhere to start or pause. Switch to Stopwatch in the widget to study without a fixed length: it counts hours and minutes and saves the time when you press the check mark.",
          )}
        </p>
      )}
    </div>
  );
}

/** Whether you also get a notification on top of other apps, with a button to turn it on or try it. */
export function NotificationStatus({ onTry }: { onTry: () => void }) {
  const [state, ask] = useNotifyState();
  return (
    <div className="mt-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          {state === "granted"
            ? t("You also get a notification on top of your other apps.")
            : state === "default"
              ? t("Also get a notification on top of your other apps?")
              : state === "denied"
                ? t("Notifications are blocked for this site, so you only see it here.")
                : t("This browser can't show notifications.")}
        </span>
        {state === "default" && (
          <button className="btn btn-primary py-1 text-xs" onClick={() => void ask()}>
            {t("Turn on")}
          </button>
        )}
        <button className="btn py-1 text-xs" onClick={onTry}>
          {t("Try it")}
        </button>
      </div>
      {state === "denied" && (
        <p className="mt-1 text-xs text-muted">
          {t("Click the icon left of the web address, allow notifications and reload the page.")}
        </p>
      )}
      {state === "granted" && (
        <p className="mt-1 text-xs text-muted">
          {t(
            "Nothing on your screen? Allow notifications for your browser in your computer's settings, and turn off Do not disturb.",
          )}
        </p>
      )}
    </div>
  );
}

/**
 * A number field you can clear and retype: it only saves whole numbers in range, and goes back to the
 * saved value when you leave it empty.
 */
export function NumberInput({
  value,
  min,
  max,
  onChange,
  className = "input",
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(String(value));
  }
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      className={className}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.round(Number(e.target.value));
        if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) {
          setPrev(n);
          onChange(n);
        }
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

// =====================================================================
// Study streak
// =====================================================================

export function StreakWidget({ widget }: { widget: Widget }) {
  const { sessions, tasks, contexts, blocks } = useData();
  const cfg = widget.config as WidgetConfigs["streak"];
  const s = useMemo(
    () => streak(sessions, studyTasks(tasks, contexts), cfg.minMinutes ?? 1, cfg.countTasks ?? true, blocks),
    [sessions, tasks, contexts, blocks, cfg.minMinutes, cfg.countTasks],
  );
  const days = Array.from({ length: 7 }, (_, i) => dayISO(i - 6));
  const best = useMemo(() => Math.max(s.days, longestStreak(s.activeDays)), [s]);
  const showBest = cfg.showBest !== false && best > 0;

  return (
    <div className="card flex items-center gap-4 p-4">
      <div className="flex flex-col items-center">
        <Flame
          size={34}
          color={s.days ? "var(--st-mastered)" : "var(--muted)"}
          fill={s.days ? "var(--st-mastered)" : "none"}
        />
        <span className="text-2xl font-bold tabular-nums">{s.days}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold">{cfg.title || t("Study streak")}</h3>
          {showBest && (
            <span className="ml-auto shrink-0 text-xs text-muted" title={t("Your longest streak")}>
              {s.days >= best ? t("🏆 Best ever") : t("Best {best}", { best: best })}
            </span>
          )}
        </div>
        <p className="mb-2 text-xs text-muted">
          {s.days === 0
            ? t("Study today to start a streak.")
            : s.today
              ? s.days === 1
                ? t("1 day in a row. Nice!")
                : t("{days} days in a row. Nice!", { days: s.days })
              : t("Study today to keep it going!")}
        </p>
        <div className="flex gap-1">
          {days.map((d) => (
            <div key={d} className="flex flex-1 flex-col items-center gap-0.5">
              <span
                className="h-5 w-full rounded"
                style={{
                  background: s.activeDays.has(d) ? "var(--st-mastered)" : "var(--hover)",
                }}
                title={d}
              />
              <span className="text-[10px] text-muted">
                {parseISO(d).toLocaleDateString(dateLocale(), { weekday: "narrow" })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StreakEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"streak">(widget);
  return (
    <div>
      <WidgetTitle widget={widget} label={t("Title")} />
      <Field label={t("A day counts when you focused at least (minutes)")}>
        <input
          type="number"
          min={1}
          className="input"
          value={cfg.minMinutes ?? 1}
          onChange={(e) => set({ minMinutes: Math.max(1, Number(e.target.value) || 1) })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={cfg.countTasks ?? true}
          onChange={(e) => set({ countTasks: e.target.checked })}
        />
        {t("Finishing a task or ticking off a planned block also counts as a study day")}
      </label>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.showBest !== false} onChange={(e) => set({ showBest: e.target.checked })} />
        {t("Show my longest streak")}
      </label>
    </div>
  );
}

// =====================================================================
// Weekly study time per course
// =====================================================================

export function WeeklyWidget({ widget }: { widget: Widget }) {
  const { sessions, courses } = useData();
  const cfg = widget.config as WidgetConfigs["weekly"];
  const [offset, setOffset] = useState(0);
  const thisWeek = weekStart();
  const start = new Date(thisWeek.getFullYear(), thisWeek.getMonth(), thisWeek.getDate() + offset * 7);
  const from = todayISO(start);
  const to = todayISO(new Date(start.getTime() + 6 * 86400000));
  const inWeek = sessions.filter((s) => s.date >= from && s.date <= to);
  const total = inWeek.reduce((a, s) => a + s.minutes, 0);

  const per = new Map<string, number>();
  inWeek.forEach((s) => per.set(s.course_id ?? "", (per.get(s.course_id ?? "") ?? 0) + s.minutes));
  const rows = [...per.entries()]
    .map(([id, m]) => ({
      course: courses.find((c) => c.id === id) ?? null,
      minutes: m,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const max = Math.max(1, ...rows.map((r) => r.minutes));
  const view = cfg.view ?? "courses";
  const target = cfg.target ?? 0;
  const dayRows = Array.from({ length: 7 }, (_, i) => {
    const iso = todayISO(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    return { iso, minutes: inWeek.filter((x) => x.date === iso).reduce((a, x) => a + x.minutes, 0) };
  });
  const dayMax = Math.max(1, ...dayRows.map((d) => d.minutes));
  const label =
    offset === 0
      ? t("This week")
      : offset === -1
        ? t("Last week")
        : `${start.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}`;

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center gap-1">
        <h3 className="text-sm font-semibold">{cfg.title || t("Study time")}</h3>
        <button className="icon-btn ml-auto" onClick={() => setOffset((o) => o - 1)} aria-label={t("Previous week")}>
          <ChevronLeft size={14} />
        </button>
        <span className="w-20 text-center text-xs text-muted">{label}</span>
        <button
          className="icon-btn"
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          disabled={offset === 0}
          aria-label={t("Next week")}
        >
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="mb-3">
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tabular-nums">{formatMinutes(total)}</span>
          {target > 0 && <span className="text-sm text-muted">/ {formatMinutes(target)}</span>}
          {target > 0 && total >= target && <span className="text-sm">🎉</span>}
        </div>
        {target > 0 && (
          <div
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover"
            title={t("{round}% of your weekly target", { round: Math.round((total / target) * 100) })}
          >
            <div
              className="h-full rounded-full bg-accent transition-[width]"
              style={{ width: `${Math.min(100, (total / target) * 100)}%` }}
            />
          </div>
        )}
      </div>
      {view === "days" ? (
        <div className="flex h-24 items-end gap-1.5">
          {dayRows.map((d) => (
            <div
              key={d.iso}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${d.iso}: ${formatMinutes(d.minutes)}`}
            >
              <div
                className="w-full rounded-t-md"
                style={{
                  height: `${(d.minutes / dayMax) * 100}%`,
                  minHeight: d.minutes ? 3 : 2,
                  background: d.minutes ? "var(--accent)" : "var(--hover)",
                }}
              />
              <span className={`text-[10px] ${d.iso === todayISO() ? "font-bold text-text" : "text-muted"}`}>
                {parseISO(d.iso).toLocaleDateString(dateLocale(), { weekday: "narrow" })}
              </span>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">{t("No focus sessions this week yet. Start the focus timer!")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.course?.id ?? "none"} className="text-sm">
              <div className="mb-0.5 flex items-center gap-1.5">
                {r.course ? <Icon value={r.course.icon} size={13} /> : null}
                <span className="min-w-0 flex-1 truncate">{r.course?.name ?? t("No course")}</span>
                <span className="text-xs tabular-nums text-muted">{formatMinutes(r.minutes)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-hover">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(r.minutes / max) * 100}%`,
                    background: r.course ? tagFg(r.course.color) : "var(--muted)",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function WeeklyEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  const [cfg, set] = useWidgetConfig<"weekly">(widget);
  const view = cfg.view ?? "courses";
  return (
    <div>
      <WidgetTitle widget={widget} placeholder={t("Study time")} onEnter={onDone} />
      <Field label={t("Show")}>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ["courses", t("Per course")],
              ["days", t("Per day")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ view: id })}
              aria-pressed={view === id}
              className={`h-8 rounded-md border text-xs ${view === id ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("Weekly target (hours, 0 for none)")}>
        <NumberInput
          value={Math.round((cfg.target ?? 0) / 60)}
          min={0}
          max={100}
          onChange={(h) => set({ target: h * 60 })}
        />
      </Field>
    </div>
  );
}

// =====================================================================
// Daily goal ring
// =====================================================================

const METRICS: { id: GoalMetric; label: string; unit: string; def: number }[] = [
  { id: "focus_minutes", label: t("Focus minutes"), unit: t("min"), def: 120 },
  { id: "pomodoros", label: t("Focus sessions"), unit: t("sessions"), def: 4 },
  { id: "tasks_done", label: t("Tasks finished"), unit: t("tasks"), def: 3 },
  {
    id: "chapters_up",
    label: t("Chapters moved forward"),
    unit: t("chapters"),
    def: 2,
  },
  {
    id: "chapters_mastered",
    label: t("Chapters mastered"),
    unit: t("chapters"),
    def: 1,
  },
  { id: "lessons_up", label: t("Lessons moved forward"), unit: t("lessons"), def: 2 },
  { id: "study_up", label: t("Chapters and lessons moved forward"), unit: t("steps"), def: 3 },
  { id: "myday_done", label: t("My Day items ticked off"), unit: t("items"), def: 5 },
  { id: "anything_done", label: t("Anything finished (tasks, chapters, lessons)"), unit: t("things"), def: 5 },
];
const DAY_NAMES = [t("Sun"), t("Mon"), t("Tue"), t("Wed"), t("Thu"), t("Fri"), t("Sat")];

function useGoalValue(metric: GoalMetric) {
  const { sessions, tasks: allTasks, chapters, lessons, blocks, contexts } = useData();
  return useCallback(
    (date: string): number => {
      // Sport tasks and sport blocks aren't study work, so they never count toward a goal.
      const tasks = studyTasks(allTasks, contexts);
      const on = (at?: string | null) => !!at && todayISO(new Date(at)) === date;
      const tasksDone = () => tasks.filter((t) => on(t.completed_at)).length;
      const chaptersUp = () => chapters.filter((c) => c.status !== "todo" && on(c.status_at)).length;
      const lessonsUp = () =>
        lessons.filter((l) => (l.status === "done" || l.status === "reviewed") && on(l.status_at)).length;
      switch (metric) {
        case "lessons_up":
          return lessonsUp();
        case "study_up":
          return chaptersUp() + lessonsUp();
        case "anything_done":
          return tasksDone() + chaptersUp() + lessonsUp();
        case "myday_done":
          // Planned and exam plan blocks ticked off on that day, plus tasks you finished that day.
          return (
            blocks.filter((b) => b.date === date && b.done && !isSportBlock(b, allTasks, contexts)).length + tasksDone()
          );
        case "focus_minutes":
          return minutesOn(sessions, date);
        case "pomodoros":
          return sessions.filter((s) => s.date === date).length;
        case "tasks_done":
          return tasks.filter((t) => t.completed_at && todayISO(new Date(t.completed_at)) === date).length;
        case "chapters_up":
          return chapters.filter((c) => c.status !== "todo" && c.status_at && todayISO(new Date(c.status_at)) === date)
            .length;
        case "chapters_mastered":
          return chapters.filter(
            (c) => c.status === "mastered" && c.status_at && todayISO(new Date(c.status_at)) === date,
          ).length;
        default:
          return 0;
      }
    },
    [metric, sessions, allTasks, contexts, chapters, lessons, blocks],
  );
}

function Ring({ pct, color, size, stroke }: { pct: number; color: string; size: number; stroke: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(1, pct))}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dashoffset .6s ease" }}
      />
    </svg>
  );
}

export function GoalWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["goal"];
  const metric = METRICS.find((m) => m.id === (cfg.metric ?? "focus_minutes"))!;
  const target = cfg.target ?? metric.def;
  const color = tagFg(cfg.color ?? "green");
  const days = cfg.days ?? [0, 1, 2, 3, 4, 5, 6];
  const valueOn = useGoalValue(metric.id);
  const today = todayISO();
  const isGoalDay = days.includes(new Date().getDay());
  const value = valueOn(today);
  const pct = value / target;
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart().getTime() + i * 86400000);
    return { iso: todayISO(d), dow: d.getDay() };
  });

  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || t("Daily goal")}</h3>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Ring pct={isGoalDay ? pct : 0} color={color} size={104} stroke={11} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold tabular-nums">
              {pct >= 1 ? "🎉" : `${Math.round(Math.min(pct, 1) * 100)}%`}
            </span>
          </div>
        </div>
        <div className="min-w-0 text-sm">
          <div className="text-2xl font-bold tabular-nums">
            {value}
            <span className="text-base font-normal text-muted"> / {target}</span>
          </div>
          <div className="text-muted">{t("{toLowerCase} today", { toLowerCase: metric.label.toLowerCase() })}</div>
          {!isGoalDay && <div className="mt-1 text-xs text-muted">{t("Rest day, no goal today.")}</div>}
          {isGoalDay && pct < 1 && (
            <div className="mt-1 text-xs text-muted">
              {t("{v} {unit} to go", { v: target - value, unit: metric.unit })}
            </div>
          )}
        </div>
      </div>
      {cfg.showWeek !== false && (
        <div className="mt-3 flex justify-between">
          {week.map((d) => {
            const on = days.includes(d.dow);
            const p = on && d.iso <= today ? valueOn(d.iso) / target : 0;
            return (
              <div key={d.iso} className="flex flex-col items-center gap-0.5" title={d.iso}>
                <Ring pct={p} color={on ? color : "var(--line)"} size={26} stroke={4} />
                <span className={`text-[10px] ${d.iso === today ? "font-bold text-text" : "text-muted"}`}>
                  {DAY_NAMES[d.dow].slice(0, 2)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GoalEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"goal">(widget);
  const metric = METRICS.find((m) => m.id === (cfg.metric ?? "focus_minutes"))!;
  const days = cfg.days ?? [0, 1, 2, 3, 4, 5, 6];
  return (
    <div>
      <WidgetTitle widget={widget} label={t("Title")} />
      <Field label={t("What to count")}>
        <select
          className="input"
          value={metric.id}
          onChange={(e) => {
            const m = METRICS.find((x) => x.id === e.target.value)!;
            set({ metric: m.id, target: m.def });
          }}
        >
          {METRICS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("Daily target ({unit})", { unit: metric.unit })}>
        <input
          type="number"
          min={1}
          className="input"
          value={cfg.target ?? metric.def}
          onChange={(e) => set({ target: Math.max(1, Number(e.target.value) || 1) })}
        />
      </Field>
      <Field label={t("Goal days")}>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() =>
                set({
                  days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d],
                })
              }
              className={`rounded-md border px-2 py-1 text-xs ${days.includes(d) ? "border-accent bg-hover font-medium" : "border-line text-muted"}`}
            >
              {DAY_NAMES[d]}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("Ring color")}>
        <ColorPicker round value={cfg.color ?? "green"} onChange={(c) => set({ color: c })} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.showWeek !== false} onChange={(e) => set({ showWeek: e.target.checked })} />
        {t("Show this week's rings")}
      </label>
    </div>
  );
}
