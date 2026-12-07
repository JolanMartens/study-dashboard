"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { TAG_COLORS } from "@/lib/constants";
import { dayISO, formatMinutes, minutesOn, streak, weekStart } from "@/lib/stats";
import type { GoalMetric, TagColor, Widget, WidgetConfigs } from "@/lib/types";
import { Icon } from "../Icon";
import { Field } from "../ui";

export function useWidgetConfig<T extends keyof WidgetConfigs>(widget: Widget) {
  const { update } = useData();
  const config = widget.config as WidgetConfigs[T];
  const set = (patch: Partial<WidgetConfigs[T]>) =>
    update("widgets", widget.id, { config: { ...config, ...patch } } as Partial<Widget>);
  return [config, set] as const;
}

// =====================================================================
// Focus timer (Pomodoro)
// =====================================================================

type Phase = "focus" | "short" | "long";
interface TimerState {
  phase: Phase;
  endsAt: number | null; // running when set
  remaining: number; // seconds left while paused
  round: number; // finished focus rounds in this cycle
  courseId: string | null;
  startedAt: number | null; // start of the current focus block (for partial sessions)
}
const STORE = "pomodoro-state";
const PHASE_LABEL: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.15, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {}
}

export function PomodoroWidget({ widget }: { widget: Widget }) {
  const { activeTerm, coursesForTerm, addSession, setStudying } = useData();
  const cfg = widget.config as WidgetConfigs["pomodoro"];
  const focus = cfg.focus ?? 25;
  const short = cfg.short ?? 5;
  const long = cfg.long ?? 15;
  const rounds = cfg.rounds ?? 4;
  const minutesFor = useCallback(
    (p: Phase) => (p === "focus" ? focus : p === "short" ? short : long),
    [focus, short, long],
  );
  const courses = coursesForTerm(activeTerm);

  const [state, setState] = useState<TimerState>(() => {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) return JSON.parse(saved);
    } catch {}
    return { phase: "focus", endsAt: null, remaining: focus * 60, round: 0, courseId: null, startedAt: null };
  });
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    localStorage.setItem(STORE, JSON.stringify(state));
  }, [state]);

  const running = state.endsAt !== null;
  const left = running ? Math.max(0, Math.round((state.endsAt! - now) / 1000)) : state.remaining;

  const finishPhase = useCallback(
    (s: TimerState, completed: boolean): TimerState => {
      if (s.phase === "focus") {
        const mins = completed ? minutesFor("focus") : s.startedAt ? (Date.now() - s.startedAt) / 60000 : 0;
        if (mins >= 1) addSession(mins, s.courseId);
        setStudying(null);
        const round = completed ? s.round + 1 : s.round;
        const next: Phase = completed ? (round % rounds === 0 ? "long" : "short") : "focus";
        return { ...s, phase: next, endsAt: null, remaining: minutesFor(next) * 60, round, startedAt: null };
      }
      return { ...s, phase: "focus", endsAt: null, remaining: minutesFor("focus") * 60, startedAt: null };
    },
    [addSession, setStudying, minutesFor, rounds],
  );

  // Tick, and finish the phase when time is up.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setNow(Date.now());
      const s = stateRef.current;
      if (s.endsAt && Date.now() >= s.endsAt) {
        if (cfg.sound !== false) beep();
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(s.phase === "focus" ? "Focus done. Take a break!" : "Break's over. Back to it!");
        }
        setState(finishPhase(s, true));
      }
    }, 500);
    return () => clearInterval(id);
  }, [running, finishPhase, cfg.sound]);

  const start = useCallback(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
    setState((s) => {
      const endsAt = Date.now() + s.remaining * 1000;
      if (s.phase === "focus") setStudying({ courseId: s.courseId, until: new Date(endsAt) });
      return { ...s, endsAt, startedAt: s.phase === "focus" ? (s.startedAt ?? Date.now()) : null };
    });
    setNow(Date.now());
  }, [setStudying]);

  const pause = useCallback(() => {
    setStudying(null);
    setState((s) => ({ ...s, endsAt: null, remaining: Math.max(0, Math.round((s.endsAt! - Date.now()) / 1000)) }));
  }, [setStudying]);

  // Keyboard shortcut "F" sends this event.
  useEffect(() => {
    const onToggle = () => (stateRef.current.endsAt ? pause() : start());
    window.addEventListener("pomodoro:toggle", onToggle);
    return () => window.removeEventListener("pomodoro:toggle", onToggle);
  }, [start, pause]);

  const reset = () => {
    setStudying(null);
    setState((s) => ({ ...s, phase: "focus", endsAt: null, remaining: focus * 60, startedAt: null }));
  };
  const skip = () => setState((s) => finishPhase(s, false));

  const total = minutesFor(state.phase) * 60;
  const pct = total ? 1 - left / total : 0;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const color = state.phase === "focus" ? "var(--st-todo)" : "var(--st-ready)";
  const R = 52;
  const C = 2 * Math.PI * R;

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Focus timer</h3>
        <span className="text-xs text-muted">
          {PHASE_LABEL[state.phase]} · round {(state.round % rounds) + (state.phase === "focus" ? 1 : 0) || rounds}/
          {rounds}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <svg width="124" height="124" viewBox="0 0 124 124" className="shrink-0">
          <circle cx="62" cy="62" r={R} fill="none" stroke="var(--hover)" strokeWidth="9" />
          <circle
            cx="62"
            cy="62"
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - pct)}
            transform="rotate(-90 62 62)"
            style={{ transition: "stroke-dashoffset .5s linear" }}
          />
          <text
            x="62"
            y="68"
            textAnchor="middle"
            fontSize="24"
            fontWeight="700"
            fill="var(--text)"
            className="tabular-nums"
          >
            {mm}:{ss}
          </text>
        </svg>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <select
            className="input py-1 text-sm"
            value={state.courseId ?? ""}
            onChange={(e) => setState((s) => ({ ...s, courseId: e.target.value || null }))}
          >
            <option value="">No course</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1">
            <button className="btn btn-primary flex-1 justify-center" onClick={running ? pause : start}>
              {running ? <Pause size={14} /> : <Play size={14} />}
              {running ? "Pause" : "Start"}
            </button>
            <button className="btn px-2" title="Skip to next phase" onClick={skip}>
              <SkipForward size={14} />
            </button>
            <button className="btn px-2" title="Reset" onClick={reset}>
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PomodoroEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"pomodoro">(widget);
  const num = (k: "focus" | "short" | "long" | "rounds", label: string, def: number, max: number) => (
    <Field label={label}>
      <input
        type="number"
        min={1}
        max={max}
        className="input"
        value={cfg[k] ?? def}
        onChange={(e) => set({ [k]: Math.max(1, Math.min(max, Number(e.target.value) || def)) })}
      />
    </Field>
  );
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {num("focus", "Focus (minutes)", 25, 180)}
        {num("short", "Short break (minutes)", 5, 60)}
        {num("long", "Long break (minutes)", 15, 90)}
        {num("rounds", "Rounds before a long break", 4, 12)}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.sound !== false} onChange={(e) => set({ sound: e.target.checked })} />
        Play a sound when time is up
      </label>
      <p className="mt-3 text-xs text-muted">
        Finished focus blocks are saved per course. They feed the streak, weekly study time and daily goal widgets.
        Press F anywhere to start or pause.
      </p>
    </div>
  );
}

// =====================================================================
// Study streak
// =====================================================================

export function StreakWidget({ widget }: { widget: Widget }) {
  const { sessions, tasks } = useData();
  const cfg = widget.config as WidgetConfigs["streak"];
  const s = useMemo(
    () => streak(sessions, tasks, cfg.minMinutes ?? 1, cfg.countTasks ?? true),
    [sessions, tasks, cfg.minMinutes, cfg.countTasks],
  );
  const days = Array.from({ length: 7 }, (_, i) => dayISO(i - 6));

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
        <h3 className="text-sm font-semibold">{cfg.title || "Study streak"}</h3>
        <p className="mb-2 text-xs text-muted">
          {s.days === 0
            ? "Study today to start a streak."
            : s.today
              ? `${s.days} day${s.days === 1 ? "" : "s"} in a row. Nice!`
              : "Study today to keep it going!"}
        </p>
        <div className="flex gap-1">
          {days.map((d) => (
            <div key={d} className="flex flex-1 flex-col items-center gap-0.5">
              <span
                className="h-5 w-full rounded"
                style={{ background: s.activeDays.has(d) ? "var(--st-mastered)" : "var(--hover)" }}
                title={d}
              />
              <span className="text-[10px] text-muted">
                {parseISO(d).toLocaleDateString("en-GB", { weekday: "narrow" })}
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
      <Field label="Title">
        <input className="input" defaultValue={cfg.title ?? ""} onBlur={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="A day counts when you focused at least (minutes)">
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
        Finishing a task also counts as a study day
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
    .map(([id, m]) => ({ course: courses.find((c) => c.id === id) ?? null, minutes: m }))
    .sort((a, b) => b.minutes - a.minutes);

  const max = Math.max(1, ...rows.map((r) => r.minutes));
  const label =
    offset === 0
      ? "This week"
      : offset === -1
        ? "Last week"
        : `${start.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center gap-1">
        <h3 className="text-sm font-semibold">{cfg.title || "Study time"}</h3>
        <button className="icon-btn ml-auto" onClick={() => setOffset((o) => o - 1)} aria-label="Previous week">
          <ChevronLeft size={14} />
        </button>
        <span className="w-20 text-center text-xs text-muted">{label}</span>
        <button
          className="icon-btn"
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          disabled={offset === 0}
          aria-label="Next week"
        >
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="mb-3 text-2xl font-bold tabular-nums">{formatMinutes(total)}</div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No focus sessions this week yet. Start the focus timer!</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.course?.id ?? "none"} className="text-sm">
              <div className="mb-0.5 flex items-center gap-1.5">
                {r.course ? <Icon value={r.course.icon} size={13} /> : null}
                <span className="min-w-0 flex-1 truncate">{r.course?.name ?? "No course"}</span>
                <span className="text-xs tabular-nums text-muted">{formatMinutes(r.minutes)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-hover">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(r.minutes / max) * 100}%`,
                    background: r.course ? `var(--tag-${r.course.color}-fg)` : "var(--muted)",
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

// =====================================================================
// Daily goal ring
// =====================================================================

const METRICS: { id: GoalMetric; label: string; unit: string; def: number }[] = [
  { id: "focus_minutes", label: "Focus minutes", unit: "min", def: 120 },
  { id: "pomodoros", label: "Focus sessions", unit: "sessions", def: 4 },
  { id: "tasks_done", label: "Tasks finished", unit: "tasks", def: 3 },
  { id: "chapters_up", label: "Chapters moved forward", unit: "chapters", def: 2 },
  { id: "chapters_mastered", label: "Chapters mastered", unit: "chapters", def: 1 },
];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function useGoalValue(metric: GoalMetric) {
  const { sessions, tasks, chapters } = useData();
  return useCallback(
    (date: string) => {
      switch (metric) {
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
      }
    },
    [metric, sessions, tasks, chapters],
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
  const color = `var(--tag-${cfg.color ?? "green"}-fg)`;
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
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || "Daily goal"}</h3>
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
          <div className="text-muted">{metric.label.toLowerCase()} today</div>
          {!isGoalDay && <div className="mt-1 text-xs text-muted">Rest day, no goal today.</div>}
          {isGoalDay && pct < 1 && (
            <div className="mt-1 text-xs text-muted">
              {target - value} {metric.unit} to go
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
      <Field label="Title">
        <input className="input" defaultValue={cfg.title ?? ""} onBlur={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="What to count">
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
      <Field label={`Daily target (${metric.unit})`}>
        <input
          type="number"
          min={1}
          className="input"
          value={cfg.target ?? metric.def}
          onChange={(e) => set({ target: Math.max(1, Number(e.target.value) || 1) })}
        />
      </Field>
      <Field label="Goal days">
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set({ days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] })}
              className={`rounded-md border px-2 py-1 text-xs ${days.includes(d) ? "border-accent bg-hover font-medium" : "border-line text-muted"}`}
            >
              {DAY_NAMES[d]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Ring color">
        <div className="flex flex-wrap gap-1.5">
          {TAG_COLORS.map((c: TagColor) => (
            <button
              key={c}
              type="button"
              title={c}
              onClick={() => set({ color: c })}
              className={`h-6 w-6 rounded-full border-2 ${(cfg.color ?? "green") === c ? "border-text" : "border-transparent"}`}
              style={{ background: `var(--tag-${c}-fg)` }}
            />
          ))}
        </div>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.showWeek !== false} onChange={(e) => set({ showWeek: e.target.checked })} />
        Show this week&apos;s rings
      </label>
    </div>
  );
}
