"use client";

import { DayRecap } from "@/components/stats/DayRecap";
import { WeekRecap } from "@/components/stats/WeekRecap";
import { EfficiencyCard } from "@/components/stats/Efficiency";
import { ChapterTime } from "@/components/stats/ChapterTime";
import { useMemo, useState } from "react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { dayISO, formatMinutes, streak, studyTasks } from "@/lib/stats";
import type { Session } from "@/lib/types";
import { useIsPhone } from "@/lib/useIsPhone";
import { Icon } from "@/components/Icon";
import { AppHeader, Chip, ChipRow, Segments, closeScreen } from "@/components/mobile/kit";
import { dateLocale, t } from "@/lib/i18n";

const RANGES = [
  { id: 30, label: t("30 days") },
  { id: 90, label: t("3 months") },
  { id: 365, label: t("Year") },
  { id: 0, label: t("All time") },
] as const;
const WEEKDAYS = [t("Mon"), t("Tue"), t("Wed"), t("Thu"), t("Fri"), t("Sat"), t("Sun")];
const WEEKDAYS_LONG = [
  t("Monday"),
  t("Tuesday"),
  t("Wednesday"),
  t("Thursday"),
  t("Friday"),
  t("Saturday"),
  t("Sunday"),
];

/** Spreads each session's minutes over the clock hours it covered (time added by hand has no known hour). */
function byHour(sessions: Session[]) {
  const out = new Array(24).fill(0) as number[];
  for (const s of sessions) {
    if (s.added) continue;
    const end = new Date(s.ended_at).getTime();
    let t = end - s.minutes * 60000;
    while (t < end - 1) {
      const d = new Date(t);
      const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const until = Math.min(end, nextHour);
      out[d.getHours()] += (until - t) / 60000;
      t = until;
    }
  }
  return out;
}

function byWeekday(sessions: Session[]) {
  const out = new Array(7).fill(0) as number[];
  for (const s of sessions) out[(new Date(s.date + "T12:00").getDay() + 6) % 7] += s.minutes;
  return out;
}

export default function StatsPage() {
  const { sessions, tasks, courses, contexts } = useData();
  const isPhone = useIsPhone();
  const [range, setRange] = useState<number>(90);
  const [courseId, setCourseId] = useState<string>("");

  const filtered = useMemo(() => {
    const from = range ? dayISO(-(range - 1)) : "0000";
    return sessions.filter((s) => s.date >= from && (!courseId || s.course_id === courseId));
  }, [sessions, range, courseId]);
  const forCourse = useMemo(() => sessions.filter((s) => !courseId || s.course_id === courseId), [sessions, courseId]);

  const total = filtered.reduce((a, s) => a + s.minutes, 0);
  const perDay = new Map<string, number>();
  filtered.forEach((s) => perDay.set(s.date, (perDay.get(s.date) ?? 0) + s.minutes));
  const studyDays = perDay.size;
  const hours = byHour(filtered);
  const days = byWeekday(filtered);
  const bestHour = hours.indexOf(Math.max(...hours));
  const bestDay = days.indexOf(Math.max(...days));
  const st = streak(sessions, studyTasks(tasks, contexts), 1, false);
  const usedCourses = courses.filter((c) => sessions.some((s) => s.course_id === c.id));
  const selectedCourse = courses.find((c) => c.id === courseId);

  return (
    <div className="mx-auto max-w-5xl">
      {isPhone ? (
        <>
          <AppHeader title={t("Stats")} back={closeScreen} />
          <Segments
            className="mb-2.5!"
            value={String(range)}
            onChange={(v) => setRange(Number(v))}
            options={RANGES.map((r) => [String(r.id), r.label] as const)}
          />
          {usedCourses.length > 0 && (
            <div className="mb-4">
              <ChipRow>
                <Chip on={!courseId} onClick={() => setCourseId("")}>
                  {t("All courses")}
                </Chip>
                {usedCourses.map((c) => (
                  <Chip key={c.id} on={courseId === c.id} onClick={() => setCourseId(courseId === c.id ? "" : c.id)}>
                    <Icon value={c.icon} size={14} />
                    <span className="max-w-40 truncate">{c.name}</span>
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
        </>
      ) : (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="page-title text-3xl font-bold">{t("Stats")}</h1>
          <div className="ml-auto flex flex-wrap gap-2">
            <select
              className="input w-auto py-1 text-sm"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">{t("All courses")}</option>
              {usedCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex rounded-md border border-line p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRange(r.id)}
                  className={`rounded px-2.5 py-1 text-sm ${range === r.id ? "bg-hover font-medium" : "text-muted"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          {t(
            "No study time yet. Add a focus timer widget to the dashboard and press Start: every finished block shows up here.",
          )}
        </div>
      ) : (
        <>
          <DayRecap />
          <WeekRecap />
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label={t("Study time")} value={formatMinutes(total)} />
            <StatTile
              label={t("Study days")}
              value={String(studyDays)}
              sub={t("{length} focus sessions", { length: filtered.filter((s) => !s.continued).length })}
            />
            <StatTile label={t("Per study day")} value={studyDays ? formatMinutes(total / studyDays) : "–"} />
            <StatTile
              label={t("Current streak")}
              value={st.days === 1 ? t("1 day") : t("{days} days", { days: st.days })}
            />
          </div>

          {selectedCourse && (
            <ChapterTime course={selectedCourse} sessions={filtered} from={range ? dayISO(-(range - 1)) : "0000"} />
          )}

          <WhenChart
            hours={hours}
            days={days}
            bestHour={hours[bestHour] ? bestHour : null}
            bestDay={total ? bestDay : null}
          />

          <EfficiencyCard sessions={filtered} allMinutes={hours} />

          <div className="card mt-6 p-5">
            <h2 className="mb-1 font-semibold">{t("Study days")}</h2>
            <p className="mb-4 text-sm text-muted">
              {isPhone
                ? t("The last 5 months. Darker means more study time that day.")
                : t("The last 12 months. Darker means more study time that day.")}
            </p>
            <Heatmap sessions={forCourse} />
          </div>
        </>
      )}
    </div>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------
// When you study: bars per hour of the day, or per weekday
// ---------------------------------------------------------------------

function WhenChart({
  hours,
  days,
  bestHour,
  bestDay,
}: {
  hours: number[];
  days: number[];
  bestHour: number | null;
  bestDay: number | null;
}) {
  const [mode, setMode] = useState<"hour" | "day">("hour");
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const values = mode === "hour" ? hours : days;
  const labels = mode === "hour" ? hours.map((_, h) => `${h}:00`) : WEEKDAYS;
  const longLabel = (i: number) => (mode === "hour" ? `${i}:00 – ${i + 1}:00` : WEEKDAYS_LONG[i]);
  const max = Math.max(1, ...values);
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  // Drawn at about its real size on phones, so the labels stay readable.
  const isPhone = useIsPhone();
  const W = isPhone ? 340 : 760;
  const H = isPhone ? 190 : 220;
  const padL = isPhone ? 32 : 44;
  const padB = 24;
  const plotW = W - padL - 8;
  const plotH = H - padB - 8;
  const slot = plotW / values.length;
  const barW = Math.max(6, Math.min(36, slot * 0.6));
  const y = (v: number) => 8 + plotH - (v / top) * plotH;

  return (
    <div className="card p-5">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t("When you study")}</h2>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-md border border-line p-0.5">
            {(["hour", "day"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded px-2.5 py-1 text-sm ${mode === m ? "bg-hover font-medium" : "text-muted"}`}
              >
                {m === "hour" ? t("By hour") : t("By weekday")}
              </button>
            ))}
          </div>
          <button className="text-sm text-muted underline-offset-2 hover:underline" onClick={() => setTable((t) => !t)}>
            {table ? t("Chart") : t("Table")}
          </button>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">
        {mode === "hour"
          ? bestHour !== null
            ? t("You study most between {bestHour}:00 and {v}:00.", { bestHour: bestHour, v: bestHour + 1 })
            : t("Total study time per hour of the day.")
          : bestDay !== null
            ? t("{v} is your biggest study day.", { v: WEEKDAYS_LONG[bestDay] })
            : t("Total study time per day of the week.")}
      </p>

      {table ? (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-left font-normal">{mode === "hour" ? t("Hour") : t("Day")}</th>
              <th className="py-1 text-right font-normal">{t("Study time")}</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-1">{longLabel(i)}</td>
                <td className="py-1 text-right tabular-nums">{formatMinutes(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("Study time chart")}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={t === 0 ? 1 : 0.6} />
                <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
                  {formatAxis(t)}
                </text>
              </g>
            ))}
            {values.map((v, i) => {
              const cx = padL + slot * i + slot / 2;
              const h = 8 + plotH - y(v);
              const r = Math.min(4, h, barW / 2);
              const x0 = cx - barW / 2;
              const yTop = y(v);
              const showLabel = mode === "day" || i % 3 === 0;
              return (
                <g key={i}>
                  {v > 0 && (
                    <path
                      d={`M${x0},${8 + plotH} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + barW - r} Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r} V${8 + plotH} Z`}
                      fill="var(--accent)"
                      opacity={hover === null || hover === i ? 1 : 0.45}
                    />
                  )}
                  {showLabel && (
                    <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)">
                      {mode === "hour" ? i : labels[i]}
                    </text>
                  )}
                  {/* Hit area wider and taller than the bar */}
                  <rect
                    x={padL + slot * i}
                    y={8}
                    width={slot}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              );
            })}
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md"
              style={{
                left: `${((padL + slot * hover + slot / 2) / W) * 100}%`,
                top: `${(y(values[hover]) / H) * 100}%`,
                marginTop: -6,
              }}
            >
              <div className="font-medium">{longLabel(hover)}</div>
              <div className="tabular-nums text-muted">{formatMinutes(values[hover])}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function niceStep(max: number) {
  const candidates = [15, 30, 60, 120, 180, 300, 600, 1200, 1800, 3000, 6000];
  return candidates.find((c) => max / c <= 5) ?? Math.ceil(max / 5);
}
function formatAxis(min: number) {
  if (min === 0) return "0";
  return min < 60 ? `${min}m` : `${Math.round((min / 60) * 10) / 10}h`;
}

// ---------------------------------------------------------------------
// Heatmap: one square per day, weeks as columns (Monday on top)
// ---------------------------------------------------------------------

const LEVELS = [0, 20, 40, 70, 100]; // % of the accent mixed into the card color
function levelOf(min: number) {
  if (min <= 0) return 0;
  if (min < 30) return 1;
  if (min < 60) return 2;
  if (min < 120) return 3;
  return 4;
}
const LEVEL_HINT = [t("None"), t("Under 30 min"), "30–60 min", "1–2 hours", "2+ hours"];
const cellColor = (level: number) =>
  level === 0 ? "var(--hover)" : `color-mix(in oklab, var(--accent) ${LEVELS[level]}%, var(--surface))`;

function Heatmap({ sessions }: { sessions: Session[] }) {
  const [hover, setHover] = useState<{
    date: string;
    min: number;
    x: number;
    y: number;
  } | null>(null);
  const perDay = new Map<string, number>();
  sessions.forEach((s) => perDay.set(s.date, (perDay.get(s.date) ?? 0) + s.minutes));

  // A year of columns (on phones what fits with squares you can see), ending with the current week.
  const cols = useIsPhone() ? 22 : 53;
  const today = new Date(todayISO() + "T12:00");
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(start.getDate() - dow - (cols - 1) * 7);
  const weeks: { date: string; future: boolean }[][] = [];
  for (let w = 0; w < cols; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      col.push({ date: todayISO(day), future: day > today });
    }
    weeks.push(col);
  }
  const GAP = 2;
  const months: { label: string; col: number }[] = [];
  weeks.forEach((col, i) => {
    const first = col.find((c) => c.date.endsWith("-01"));
    if (first && i < cols - 1)
      months.push({
        label: new Date(first.date + "T12:00").toLocaleDateString(dateLocale(), {
          month: "short",
        }),
        col: i,
      });
  });

  return (
    <div className="relative" data-heatmap>
      <div className="grid grid-cols-[28px_1fr] gap-x-1.5">
        <div />
        <div className="relative h-4 text-[11px] text-muted">
          {months.map((m) => (
            <span key={m.col} className="absolute" style={{ left: `${(m.col / cols) * 100}%` }}>
              {m.label}
            </span>
          ))}
        </div>
        <div className="grid grid-rows-7 text-[10px] text-muted" style={{ gap: GAP }}>
          {WEEKDAYS.map((d, i) => (
            <span key={d} className="flex items-center">
              {i % 2 === 0 ? d : ""}
            </span>
          ))}
        </div>
        <div
          className="grid grid-flow-col grid-rows-7"
          style={{
            gap: GAP,
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          }}
        >
          {weeks.flat().map((c) => {
            const min = perDay.get(c.date) ?? 0;
            return (
              <div
                key={c.date}
                className="aspect-square rounded-[3px]"
                style={{
                  background: c.future ? "transparent" : cellColor(levelOf(min)),
                }}
                onMouseEnter={(e) => {
                  if (c.future) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const p = (e.currentTarget.closest("[data-heatmap]") as HTMLElement).getBoundingClientRect();
                  setHover({
                    date: c.date,
                    min,
                    x: r.left - p.left + r.width / 2,
                    y: r.top - p.top,
                  });
                }}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1 text-[11px] text-muted">
        {t("Less")}
        {LEVELS.map((_, l) => (
          <span
            key={l}
            title={LEVEL_HINT[l]}
            className="inline-block h-3 w-3 rounded-[3px]"
            style={{ background: cellColor(l) }}
          />
        ))}
        {t("More")}
      </div>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: hover.x, top: hover.y - 6 }}
        >
          <div className="font-medium">
            {new Date(hover.date + "T12:00").toLocaleDateString(dateLocale(), {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </div>
          <div className="text-muted">{hover.min ? formatMinutes(hover.min) : t("No study time")}</div>
        </div>
      )}
    </div>
  );
}
