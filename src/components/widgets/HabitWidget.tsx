"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { ChartColumn, Check, ChevronLeft, ChevronRight, Flame, Plus, Trash2 } from "lucide-react";
import { parseISO, shortDate, todayISO, uid } from "@/lib/dates";
import {
  HABIT_HISTORY_DAYS,
  addDays,
  completion,
  dayShare,
  daysFrom,
  goalOf,
  habitStart,
  habitStreak,
  isDone,
  lastMonths,
  lastWeeks,
  mondayOf,
  perfectDays,
  tickCount,
  todayProgress,
  toggleHabit,
  weekCount,
  weekdayOf,
  weekdayShares,
  type HabitLog,
  type HabitStreak,
} from "@/lib/habits";
import type { Habit, Widget } from "@/lib/types";
import { TAG_COLORS, tagFg } from "@/lib/constants";
import { confetti } from "@/lib/confetti";
import { dateLocale, t } from "@/lib/i18n";
import { useIsPhone } from "@/lib/useIsPhone";
import { Field, Modal } from "../ui";
import { IconPicker } from "../IconPicker";
import { Icon } from "../Icon";
import { useWidgetConfig } from "./FocusWidgets";
import { ColorDot } from "./LifeWidgets";

const longDate = (d: string) =>
  parseISO(d).toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const weekdayName = (i: number, weekday: "narrow" | "short" | "long") =>
  new Date(2024, 0, 1 + i).toLocaleDateString(dateLocale(), { weekday }); // 1 January 2024 is a Monday
const percent = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

function streakText(n: number, unit: HabitStreak["unit"]) {
  if (unit === "week") return n === 1 ? t("1 week") : t("{n} weeks", { n });
  return n === 1 ? t("1 day") : t("{days} days", { days: n });
}

/** The log of a habit widget, and a toggle that celebrates when everything for today is done. */
function useHabits(widget: Widget) {
  const [cfg, set] = useWidgetConfig<"habits">(widget);
  const habits = cfg.habits ?? [];
  const log = cfg.log ?? {};
  const today = todayISO();
  const toggle = (date: string, id: string, el: HTMLElement) => {
    const next = toggleHabit(log, date, id, today);
    set({ log: next });
    if (date !== today || !isDone(next, today, id)) return;
    const p = todayProgress(next, habits, today);
    if (p.done === p.total) {
      const r = el.getBoundingClientRect();
      confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
  };
  return { cfg, set, habits, log, today, toggle };
}

export function HabitsWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const { cfg, habits, log, today, toggle } = useHabits(widget);
  // null: closed. "": all habits. Otherwise the id of one habit.
  const [stats, setStats] = useState<string | null>(null);
  const days = cfg.days ?? 7;
  const dates = daysFrom(addDays(today, 1 - days), today);
  const progress = todayProgress(log, habits, today);
  const allDone = progress.total > 0 && progress.done === progress.total;
  const cols = { gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` };

  return (
    <div className="card @container p-4">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{cfg.title || t("Habits")}</h3>
        {progress.total > 0 && (
          <span className={`shrink-0 text-xs tabular-nums ${allDone ? "font-medium" : "text-muted"}`}>
            {allDone ? t("All done today 🎉") : t("{done}/{total} today", { ...progress })}
          </span>
        )}
        {habits.length > 0 && (
          <button
            className="icon-btn -my-1 shrink-0"
            title={t("Habit stats")}
            aria-label={t("Habit stats")}
            onClick={() => setStats("")}
          >
            <ChartColumn size={15} />
          </button>
        )}
      </div>
      {habits.length === 0 ? (
        <button onClick={onEdit} className="w-full py-3 text-sm text-muted">
          <Plus size={14} className="mr-1 inline" /> {t("Add your first habit")}
        </button>
      ) : (
        <>
          <div className="mb-1 flex gap-3">
            <div className="hidden w-2/5 shrink-0 @md:block" />
            <div className="grid flex-1 gap-1 text-center text-[11px] text-muted" style={cols}>
              {dates.map((d) => (
                <span key={d} title={longDate(d)} className={d === today ? "font-semibold text-text" : ""}>
                  {days <= 7 ? weekdayName(weekdayOf(d), "narrow") : Number(d.slice(8))}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2.5 @md:gap-1.5">
            {habits.map((h) => {
              const s = habitStreak(log, h, today);
              const goal = goalOf(h);
              return (
                <div key={h.id} className="flex flex-col gap-1 @md:flex-row @md:items-center @md:gap-3">
                  <button
                    onClick={() => setStats(h.id)}
                    title={t("Stats for {name}", { name: h.name })}
                    className="flex min-w-0 items-center gap-1.5 rounded text-left text-sm hover:underline @md:w-2/5 @md:shrink-0"
                  >
                    <Icon value={h.icon} size={14} />
                    <span className="min-w-0 flex-1 truncate">{h.name}</span>
                    {goal < 7 && (
                      <span className="shrink-0 text-xs text-muted tabular-nums">
                        {t("{n}/{goal} this week", { n: weekCount(log, mondayOf(today), h.id), goal })}
                      </span>
                    )}
                    {s.now > 0 && (
                      <span
                        className="flex shrink-0 items-center gap-0.5 text-xs text-muted tabular-nums"
                        title={t("Streak: {v}", { v: streakText(s.now, s.unit) })}
                      >
                        <Flame size={12} color="var(--st-mastered)" fill="var(--st-mastered)" />
                        {s.unit === "week" ? t("{n} wk", { n: s.now }) : s.now}
                      </span>
                    )}
                  </button>
                  <div className="grid flex-1 gap-1" style={cols}>
                    {dates.map((d) => {
                      const done = isDone(log, d, h.id);
                      return (
                        <button
                          key={d}
                          onClick={(e) => toggle(d, h.id, e.currentTarget)}
                          title={`${h.name}, ${longDate(d)}`}
                          aria-label={`${h.name}, ${longDate(d)}`}
                          aria-pressed={done}
                          className={`flex h-6 items-center justify-center rounded-md transition-transform active:scale-90 ${
                            d === today && !done ? "ring-1 ring-[var(--muted)] ring-inset" : ""
                          }`}
                          style={{ background: done ? tagFg(h.color) : "var(--hover)" }}
                        >
                          {done && <Check size={13} strokeWidth={3} className="text-[var(--surface)]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {stats !== null &&
        createPortal(
          <HabitStats widget={widget} selected={stats} onSelect={setStats} onClose={() => setStats(null)} />,
          document.body,
        )}
    </div>
  );
}

// =====================================================================
// Stats popup
// =====================================================================

const RANGES = [
  { days: 30, label: t("30 days") },
  { days: 91, label: t("3 months") },
  { days: 365, label: t("12 months") },
];

function HabitStats({
  widget,
  selected,
  onSelect,
  onClose,
}: {
  widget: Widget;
  selected: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { cfg, habits, log, today, toggle } = useHabits(widget);
  const [range, setRange] = useState(30);
  const one = habits.find((h) => h.id === selected) ?? null;
  const list = one ? [one] : habits;
  const from = addDays(today, 1 - range);
  const color = one ? tagFg(one.color) : "var(--accent)";

  const streaks = habits.map((h) => ({ h, s: habitStreak(log, h, today) }));
  const mine = streaks.find((x) => x.h.id === one?.id)?.s;
  // Days and weeks can't be compared as numbers, so the longest one in days wins.
  const top = [...streaks].sort((a, b) => inDays(b.s) - inDays(a.s))[0];

  const periods = range === 365 ? lastMonths(today) : lastWeeks(range === 30 ? 5 : 13, today);
  const trend = periods.map((p) => {
    const value = completion(log, list, p.from, p.to, today);
    return range === 365
      ? {
          value,
          label: parseISO(p.from).toLocaleDateString(dateLocale(), { month: "short" }),
          long: parseISO(p.from).toLocaleDateString(dateLocale(), { month: "long", year: "numeric" }),
        }
      : { value, label: shortDate(p.from), long: `${shortDate(p.from)} – ${shortDate(p.to)}` };
  });
  const shares = weekdayShares(log, list, from, today);
  const bestShare = Math.max(...shares.map((v) => v ?? 0));
  const best = shares.indexOf(bestShare);
  const hasTicks = tickCount(log, list, from, today) > 0;

  return (
    <Modal title={cfg.title || t("Habits")} onClose={onClose} width={680}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Pill on={!one} onClick={() => onSelect("")}>
          {t("All habits")}
        </Pill>
        {habits.map((h) => (
          <Pill key={h.id} on={one?.id === h.id} onClick={() => onSelect(h.id)}>
            <Icon value={h.icon} size={13} />
            <span className="max-w-36 truncate">{h.name}</span>
          </Pill>
        ))}
      </div>
      <div className="mb-4 flex">
        <div className="flex rounded-md border border-line p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.days}
              onClick={() => setRange(r.days)}
              aria-pressed={range === r.days}
              className={`rounded px-2.5 py-1 text-xs ${range === r.days ? "bg-hover font-medium" : "text-muted"}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile
          label={t("Goal reached")}
          value={percent(completion(log, list, from, today, today))}
          sub={
            one ? (goalOf(one) === 7 ? t("Every day") : t("{n}× a week", { n: goalOf(one) })) : t("All habits together")
          }
        />
        {one && mine ? (
          <>
            <Tile label={t("Current streak")} value={streakText(mine.now, mine.unit)} />
            <Tile label={t("Best streak")} value={streakText(mine.best, mine.unit)} />
          </>
        ) : (
          <>
            <Tile
              label={t("Longest streak now")}
              value={top?.s.now ? streakText(top.s.now, top.s.unit) : "–"}
              sub={top?.s.now ? top.h.name : undefined}
            />
            <Tile
              label={t("Perfect days")}
              value={String(perfectDays(log, habits, from, today))}
              sub={t("Every daily habit done")}
            />
          </>
        )}
        <Tile label={t("Times done")} value={String(tickCount(log, list, from, today))} />
      </div>

      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <section>
          <h3 className="text-sm font-semibold">{range === 365 ? t("Per month") : t("Per week")}</h3>
          <p className="mb-3 text-xs text-muted">{t("How much of your goal you reached")}</p>
          <Bars data={trend} color={color} />
        </section>
        <section>
          <h3 className="text-sm font-semibold">{t("Per weekday")}</h3>
          <p className="mb-3 text-xs text-muted">
            {hasTicks
              ? t("{day} is your strongest day", { day: capital(weekdayName(best, "long")) })
              : t("How often you did it on each day")}
          </p>
          <Bars
            data={shares.map((value, i) => ({
              value,
              label: weekdayName(i, "short"),
              long: capital(weekdayName(i, "long")),
            }))}
            color={color}
          />
        </section>
      </div>

      {one ? (
        <MonthCalendar key={one.id} habit={one} log={log} today={today} onToggle={toggle} />
      ) : (
        <>
          <section className="mb-5">
            <h3 className="mb-2 text-sm font-semibold">{t("Per habit")}</h3>
            <div className="flex flex-col gap-1">
              {streaks.map(({ h, s }) => {
                const rate = completion(log, [h], from, today, today);
                return (
                  <button
                    key={h.id}
                    onClick={() => onSelect(h.id)}
                    title={t("Stats for {name}", { name: h.name })}
                    className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                  >
                    <Icon value={h.icon} size={15} />
                    <span className="w-24 shrink-0 truncate sm:w-40">{h.name}</span>
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-hover">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${(rate ?? 0) * 100}%`, background: tagFg(h.color) }}
                      />
                    </span>
                    <span className="w-10 shrink-0 text-right tabular-nums">{percent(rate)}</span>
                    <span className="flex w-20 shrink-0 items-center justify-end gap-1 text-xs text-muted tabular-nums">
                      {s.now > 0 && (
                        <>
                          <Flame size={12} color="var(--st-mastered)" fill="var(--st-mastered)" />
                          {streakText(s.now, s.unit)}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <YearMap habits={habits} log={log} today={today} />
        </>
      )}
    </Modal>
  );
}

const inDays = (s: HabitStreak) => s.now * (s.unit === "week" ? 7 : 1);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
        on ? "border-accent bg-hover font-medium" : "border-line text-muted hover:bg-hover"
      }`}
    >
      {children}
    </button>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 text-xl font-semibold">{value}</div>
      {sub && (
        <div className="truncate text-xs text-muted" title={sub}>
          {sub}
        </div>
      )}
    </div>
  );
}

/** Bars from 0 to 100%. Hover, tap or tab to a bar to read it. */
function Bars({ data, color }: { data: { value: number | null; label: string; long: string }[]; color: string }) {
  const [active, setActive] = useState<number | null>(null);
  // With many bars only some get a label, counted from the newest one.
  const every = Math.ceil(data.length / 7);
  const shown = active === null ? null : data[active];
  return (
    <div>
      <div className="relative h-28 pl-9" onMouseLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((v) => (
          <div
            key={v}
            className="pointer-events-none absolute right-0 left-9 border-t border-line"
            style={{ top: `${(1 - v) * 100}%` }}
          >
            <span className="absolute right-full mr-1.5 -translate-y-1/2 text-[10px] text-muted tabular-nums">
              {v * 100}%
            </span>
          </div>
        ))}
        <div className="relative flex h-full">
          {data.map((d, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${d.long}: ${d.value === null ? t("Nothing yet") : percent(d.value)}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
              className="flex h-full flex-1 cursor-default items-end justify-center"
            >
              <span
                className="w-3/5 max-w-6 rounded-t transition-opacity"
                style={{
                  height: `${(d.value ?? 0) * 100}%`,
                  background: color,
                  opacity: active === null || active === i ? 1 : 0.45,
                }}
              />
            </button>
          ))}
        </div>
        {shown && active !== null && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-md"
            style={{ left: `calc(36px + (100% - 36px) * ${Math.min(0.8, Math.max(0.15, (active + 0.5) / data.length))})` }}
          >
            <span className="font-medium">{shown.value === null ? t("Nothing yet") : percent(shown.value)}</span>{" "}
            <span className="text-muted">{shown.long}</span>
          </div>
        )}
      </div>
      <div className="mt-1 flex pl-9 text-[10px] text-muted">
        {data.map((d, i) => (
          <span key={i} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
            {(data.length - 1 - i) % every === 0 ? d.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One month of one habit. Click a day to tick it, also one you forgot. */
function MonthCalendar({
  habit,
  log,
  today,
  onToggle,
}: {
  habit: Habit;
  log: HabitLog;
  today: string;
  onToggle: (date: string, id: string, el: HTMLElement) => void;
}) {
  const [back, setBack] = useState(0);
  const now = parseISO(today);
  const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const firstISO = todayISO(first);
  const lastISO = todayISO(new Date(first.getFullYear(), first.getMonth() + 1, 0));
  const oldest = addDays(today, -HABIT_HISTORY_DAYS);
  const dates = daysFrom(firstISO, lastISO);
  const count = dates.filter((d) => isDone(log, d, habit.id)).length;
  return (
    <section>
      <div className="mb-2 flex items-center gap-1">
        <div className="flex-1">
          <h3 className="text-sm font-semibold">
            {capital(first.toLocaleDateString(dateLocale(), { month: "long", year: "numeric" }))}
          </h3>
          <p className="text-xs text-muted">
            {count === 1 ? t("Done on 1 day.") : t("Done on {count} days.", { count })}{" "}
            {t("Click a day to tick it or undo it.")}
          </p>
        </div>
        <button
          className="icon-btn"
          title={t("Previous month")}
          aria-label={t("Previous month")}
          disabled={firstISO <= oldest}
          style={{ opacity: firstISO <= oldest ? 0.3 : 1 }}
          onClick={() => setBack(back + 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          className="icon-btn"
          title={t("Next month")}
          aria-label={t("Next month")}
          disabled={back === 0}
          style={{ opacity: back === 0 ? 0.3 : 1 }}
          onClick={() => setBack(back - 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="text-[11px] text-muted">
            {weekdayName(i, "short")}
          </span>
        ))}
        {dates.map((d, i) => {
          const done = isDone(log, d, habit.id);
          const off = d > today || d < oldest;
          return (
            <button
              key={d}
              disabled={off}
              onClick={(e) => onToggle(d, habit.id, e.currentTarget)}
              aria-pressed={done}
              aria-label={longDate(d)}
              className={`h-9 rounded-md tabular-nums ${done ? "font-semibold text-[var(--surface)]" : ""} ${
                off ? "text-muted opacity-40" : ""
              } ${d === today && !done ? "ring-1 ring-[var(--muted)] ring-inset" : ""}`}
              style={{
                background: done ? tagFg(habit.color) : off ? undefined : "var(--hover)",
                ...(i === 0 ? { gridColumnStart: weekdayOf(d) + 1 } : {}),
              }}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </section>
  );
}

const LEVELS = [0, 25, 50, 75, 100]; // % of the accent mixed into the card color
const levelColor = (level: number) =>
  level === 0 ? "var(--hover)" : `color-mix(in oklab, var(--accent) ${LEVELS[level]}%, var(--surface))`;

/** A square per day, weeks as columns: darker when more of that day's habits are done. */
function YearMap({ habits, log, today }: { habits: Habit[]; log: HabitLog; today: string }) {
  const isPhone = useIsPhone();
  const cols = isPhone ? 22 : 53;
  const [hover, setHover] = useState<string | null>(null);
  const starts = habits.map((h) => ({ id: h.id, start: habitStart(log, h) }));
  const from = addDays(mondayOf(today), (1 - cols) * 7);
  const dates = daysFrom(from, today);
  const months = dates
    .map((d, i) => ({ d, col: Math.floor(i / 7) }))
    .filter((x) => x.d.endsWith("-01") && x.col < cols - 1);
  const info = hover ? dayShare(log, starts, hover) : null;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-sm font-semibold">{isPhone ? t("The last 5 months") : t("The last 12 months")}</h3>
        <p className="text-xs text-muted" aria-live="polite">
          {hover && info
            ? `${longDate(hover)}: ${info.total ? t("{done} of {total} done", { ...info }) : t("Nothing yet")}`
            : t("A stronger color means more habits done that day.")}
        </p>
      </div>
      <div className="relative h-4 text-[10px] text-muted">
        {months.map((m) => (
          <span key={m.d} className="absolute" style={{ left: `${(m.col / cols) * 100}%` }}>
            {parseISO(m.d).toLocaleDateString(dateLocale(), { month: "short" })}
          </span>
        ))}
      </div>
      <div
        className="grid grid-flow-col grid-rows-7 gap-0.5"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        onMouseLeave={() => setHover(null)}
      >
        {dates.map((d) => {
          const s = dayShare(log, starts, d);
          return (
            <span
              key={d}
              onMouseEnter={() => setHover(d)}
              onClick={() => setHover(d)}
              className="aspect-square rounded-[3px]"
              style={{ background: levelColor(s.done ? Math.ceil((s.done / s.total) * 4) : 0) }}
            />
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-muted">
        {t("Less")}
        {LEVELS.map((_, l) => (
          <span key={l} className="inline-block h-3 w-3 rounded-[3px]" style={{ background: levelColor(l) }} />
        ))}
        {t("More")}
      </div>
    </section>
  );
}

// =====================================================================
// Editor
// =====================================================================

export function HabitsEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"habits">(widget);
  const habits = cfg.habits ?? [];
  const [name, setName] = useState("");
  const setHabits = (next: Habit[]) => set({ habits: next });
  const add = () => {
    if (!name.trim()) return;
    const color = TAG_COLORS[(habits.length + 4) % TAG_COLORS.length];
    setHabits([...habits, { id: uid(), name: name.trim(), icon: "✅", color, goal: 7, created: todayISO() }]);
    setName("");
  };
  return (
    <div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={t("Habits")}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={t("Days shown")}>
        <div className="flex gap-1">
          {[5, 7, 10, 14].map((n) => (
            <button
              key={n}
              onClick={() => set({ days: n })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.days ?? 7) === n ? "border-accent bg-hover" : "border-line"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("Habits")}>
        <div className="flex flex-col gap-1">
          {habits.map((h) => (
            <div key={h.id} className="flex items-center gap-2">
              <IconPicker
                size="sm"
                value={h.icon}
                onChange={(icon) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, icon } : x)))}
              />
              <input
                className="input min-w-0 flex-1 py-1"
                value={h.name}
                onChange={(e) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)))}
              />
              <select
                className="input w-auto shrink-0 py-1 text-sm"
                title={t("How often")}
                aria-label={t("How often")}
                value={goalOf(h)}
                onChange={(e) =>
                  setHabits(habits.map((x) => (x.id === h.id ? { ...x, goal: Number(e.target.value) } : x)))
                }
              >
                <option value={7}>{t("Every day")}</option>
                {[6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {t("{n}× a week", { n })}
                  </option>
                ))}
              </select>
              <ColorDot
                value={h.color}
                onChange={(color) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, color } : x)))}
              />
              <button
                className="icon-btn"
                title={t("Remove")}
                onClick={() => setHabits(habits.filter((x) => x.id !== h.id))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <input
              className="input flex-1"
              placeholder={t("e.g. Drink water, Read 20 min, Gym")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <button className="btn" onClick={add}>
              <Plus size={14} /> {t("Add")}
            </button>
          </div>
        </div>
      </Field>
      <p className="text-xs text-muted">
        {t("Click a square to tick a day. Click a habit's name or the chart button to see its stats.")}
      </p>
    </div>
  );
}
