"use client";

/** The day recap on the Stats page: yesterday as a 24-hour ring that draws itself, and as bars per hour. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RotateCcw, Sparkles } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { blocksOf, dayRecap, minutesIn, type DayRecap as Recap, type Kind, type Part } from "@/lib/dayRecap";
import { addDays } from "@/lib/plan";
import { formatMinutes } from "@/lib/stats";
import { readRaw, writeRaw } from "@/lib/tabStore";
import { useTimer } from "@/components/focus/TimerProvider";
import { Modal } from "@/components/ui";
import { dateLocale, t } from "@/lib/i18n";

const COLOR: Record<Kind, string> = {
  study: "var(--accent)",
  break: "var(--st-mastered)",
  none: "var(--muted)",
};
/** The day that already drew itself on this device: once a day is nice, every visit isn't. */
const PLAYED_STORE = "day-recap-played";
const PLAY_MS = 7000;

const clock = (m: number) => {
  const v = Math.floor(m);
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};
/** A gentle start and stop, and the same speed in between. */
function ease(p: number) {
  const e = 0.08;
  const v = 1 / (1 - e);
  return p < e ? (v * p * p) / (2 * e) : p > 1 - e ? 1 - (v * (1 - p) ** 2) / (2 * e) : v * (p - e / 2);
}
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function dayName(date: string) {
  const today = todayISO();
  const day = parseISO(date).toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" });
  if (date === today) return `${t("Today")}, ${day}`;
  if (date === addDays(today, -1)) return `${t("Yesterday")}, ${day}`;
  return day;
}

export function DayRecap() {
  const { sessions } = useData();
  const today = todayISO();
  const yesterday = addDays(today, -1);
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? yesterday;
  const [screen, setScreen] = useState<"day" | "hour">("day");
  const r = useMemo(() => dayRecap(sessions, date), [sessions, date]);
  const from = r.parts[0]?.from ?? 0;
  const to = r.parts[r.parts.length - 1]?.to ?? 0;
  const lastDay = useMemo(
    () => sessions.reduce((a, s) => (s.date < date && s.date > a ? s.date : a), ""),
    [sessions, date],
  );

  // ---------- The replay: `at` is how far the day is drawn (minutes), null when it's all there ----------
  const [at, setAt] = useState<number | null>(null);
  const frame = useRef(0);
  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setAt(null);
  }, []);
  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (to <= from || calm()) return setAt(null);
    const began = performance.now();
    const step = (now: number) => {
      const p = Math.max(0, (now - began) / PLAY_MS);
      if (p >= 1) return setAt(null);
      setAt(from + (to - from) * ease(p));
      frame.current = requestAnimationFrame(step);
    };
    setAt(from);
    frame.current = requestAnimationFrame(step);
  }, [from, to]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Yesterday draws itself the first time you see it.
  const box = useRef<HTMLDivElement>(null);
  const canPlay = date === yesterday && screen === "day" && r.parts.length > 0;
  useEffect(() => {
    const el = box.current;
    if (!el || !canPlay || readRaw(PLAYED_STORE) === yesterday) return;
    const seen = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        seen.disconnect();
        writeRaw(PLAYED_STORE, yesterday);
        play();
      },
      { threshold: 0.4 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [canPlay, yesterday, play]);

  const go = (d: string) => {
    stop();
    setPicked(d === yesterday ? null : d);
  };
  const show = (s: "day" | "hour") => {
    stop();
    setScreen(s);
  };

  const shown = at ?? to;
  const live = at !== null;
  const tiles: [number, string, Kind][] = [
    [live ? Math.min(r.studied, minutesIn(r.parts, "study", 0, shown)) : r.studied, t("studied"), "study"],
    [minutesIn(r.parts, "break", 0, shown), t("on a break"), "break"],
    [minutesIn(r.parts, "none", 0, shown), t("nothing in between"), "none"],
  ];

  return (
    <section className="card mb-6 p-5" data-day-recap>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t("Day recap")}</h2>
        <div className="flex items-center">
          <button className="icon-btn" onClick={() => go(addDays(date, -1))} aria-label={t("Previous day")}>
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-36 text-center text-sm text-muted">{dayName(date)}</span>
          <button
            className="icon-btn"
            disabled={date >= today}
            onClick={() => go(addDays(date, 1))}
            aria-label={t("Next day")}
          >
            <ChevronRight size={15} />
          </button>
        </div>
        {r.parts.length > 0 && (
          <div className="flex items-center gap-2 max-md:w-full md:ml-auto">
            <div className="flex rounded-md border border-line p-0.5 max-md:flex-1">
              {(["day", "hour"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => show(s)}
                  aria-pressed={screen === s}
                  className={`rounded px-2.5 py-1 text-sm max-md:flex-1 ${screen === s ? "bg-hover font-medium" : "text-muted"}`}
                >
                  {s === "day" ? t("Your day") : t("Per hour")}
                </button>
              ))}
            </div>
            <button
              className="btn py-1 text-sm"
              onClick={() => {
                setScreen("day");
                play();
              }}
            >
              <RotateCcw size={14} /> {t("Replay")}
            </button>
          </div>
        )}
      </div>

      {r.parts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-hover px-4 py-8 text-center text-sm text-muted">
          {r.byHand > 0
            ? t("You added {time} by hand, so there's no time of day to show.", { time: formatMinutes(r.byHand) })
            : t("No study time on this day.")}
          {lastDay && (
            <button className="btn py-1 text-sm" onClick={() => go(lastDay)}>
              {t("Show {day}", { day: dayName(lastDay) })}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5 lg:flex-row" ref={box}>
          <div key={`${date}-${screen}`} className="day-recap-screen min-w-0 flex-1 lg:min-h-80">
            {screen === "day" ? <DayRing r={r} at={at} /> : <HourBars r={r} date={date} />}
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 lg:w-52 lg:grid-cols-1">
            {tiles.map(([m, label, kind]) => (
              <div key={kind} className="flex flex-col justify-center rounded-lg bg-hover p-3 lg:px-4">
                <div className="text-xl font-extrabold tabular-nums md:text-3xl">{formatMinutes(Math.floor(m))}</div>
                <div className="flex items-start gap-1.5 text-xs text-muted">
                  <Swatch kind={kind} /> {label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {r.parts.length > 0 && r.byHand > 0 && (
        <p className="mt-3 text-xs text-muted">
          {t("{time} of this was added by hand, so it has no time of day.", { time: formatMinutes(r.byHand) })}
        </p>
      )}
    </section>
  );
}

function Swatch({ kind }: { kind: Kind }) {
  return (
    <span
      className={`mt-[3px] h-2.5 w-2.5 shrink-0 rounded-[3px] ${kind === "none" ? "border-[1.5px] border-dashed border-muted" : ""}`}
      style={kind === "none" ? undefined : { background: COLOR[kind] }}
      aria-hidden
    />
  );
}

// ---------------------------------------------------------------------
// The ring: midnight at the bottom, noon on top
// ---------------------------------------------------------------------

const C = 150;
const R = 118;
const W = 25;
const point = (minute: number, r: number) => {
  const a = (minute / 1440) * 2 * Math.PI + Math.PI / 2;
  return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
};
const arc = (from: number, to: number) => `M${point(from, R)}A${R} ${R} 0 ${to - from > 720 ? 1 : 0} 1 ${point(to, R)}`;

function DayRing({ r, at }: { r: Recap; at: number | null }) {
  const end = r.parts[r.parts.length - 1].to;
  const now = at ?? end;
  const current = r.parts.find((p) => now < p.to) ?? r.parts[r.parts.length - 1];
  const [x, y] = point(now, R).split(" ").map(Number);
  const doing = { study: t("studying"), break: t("on a break"), none: t("nothing") }[current.kind];
  return (
    <div className="flex h-full flex-col items-center gap-5 md:flex-row md:gap-8">
      <svg
        viewBox="0 0 300 300"
        className="w-64 shrink-0 md:w-72"
        role="img"
        aria-label={t(
          "Your day on a 24-hour ring: {studied} studied, {breaks} on a break, {nothing} nothing in between.",
          { studied: formatMinutes(r.studied), breaks: formatMinutes(r.onBreak), nothing: formatMinutes(r.nothing) },
        )}
      >
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--hover)" strokeWidth={W} />
        {Array.from({ length: 24 }, (_, h) => (
          <path
            key={h}
            d={`M${point(h * 60, R + W / 2 + 5)}L${point(h * 60, R + W / 2 + (h % 6 ? 8 : 11))}`}
            stroke="var(--muted)"
            strokeWidth={h % 6 ? 1 : 2}
            opacity={h % 6 ? 0.4 : 0.8}
          />
        ))}
        <g fontSize="12" fill="var(--muted)" textAnchor="middle">
          <text x={C} y={C + R - 22}>
            00
          </text>
          <text x={C - R + 26} y={C + 4}>
            06
          </text>
          <text x={C} y={C - R + 31}>
            12
          </text>
          <text x={C + R - 26} y={C + 4}>
            18
          </text>
        </g>
        {r.parts.map((p) => {
          const to = Math.min(now, p.to);
          if (to - p.from < 0.5) return null;
          if (p.kind === "none") {
            // Round dots stick out, so they stay clear of the pieces next to them.
            if (to - p.from < 10) return null;
            return (
              <path
                key={p.from}
                d={arc(p.from + 4, to - 4)}
                fill="none"
                stroke="var(--muted)"
                strokeWidth={2.5}
                strokeDasharray="1.5 6"
                strokeLinecap="round"
              />
            );
          }
          const gap = Math.min(0.9, (to - p.from) / 4);
          return (
            <path key={p.from} d={arc(p.from + gap, to - gap)} fill="none" stroke={COLOR[p.kind]} strokeWidth={W} />
          );
        })}
        {at !== null && (
          <circle cx={x} cy={y} r={9} fill="var(--surface)" stroke={COLOR[current.kind]} strokeWidth={4} />
        )}
        <g textAnchor="middle">
          <text
            x={C}
            y={C + 6}
            fontSize={at === null ? 31 : 36}
            fontWeight="800"
            fill="var(--text)"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {at === null ? formatMinutes(r.studied) : clock(now)}
          </text>
          <text x={C} y={C + 27} fontSize="13" fill="var(--muted)">
            {at === null ? t("studied") : doing}
          </text>
        </g>
      </svg>
      <DayList parts={r.parts} now={now} />
    </div>
  );
}

const partName = (from: number) =>
  from < 300 ? t("Night") : from < 720 ? t("Morning") : from < 1080 ? t("Afternoon") : t("Evening");

/** Next to the ring: each block of studying and each hole, with its times. */
function DayList({ parts, now }: { parts: Part[]; now: number }) {
  const blocks = useMemo(() => blocksOf(parts), [parts]);
  const longest = Math.max(...blocks.map((b) => b.to - b.from));
  return (
    <ul className="flex w-full min-w-0 flex-1 flex-col gap-4 md:max-h-80 md:gap-5 md:overflow-y-auto md:pr-1">
      {blocks.map((b) => {
        const to = Math.min(now, b.to);
        const on = now > b.from;
        const pct = (m: number) => `${(m / longest) * 100}%`;
        return (
          // Always takes its place, so nothing jumps while the day is drawn.
          <li
            key={b.from}
            className="transition duration-300"
            style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateX(16px)" }}
          >
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className={b.nothing ? "text-muted" : "font-semibold"}>
                {b.nothing ? t("Nothing") : partName(b.from)}
                {b.nothing && <span className="ml-1.5 font-semibold">{formatMinutes(Math.max(0, to - b.from))}</span>}
              </span>
              <span className="shrink-0 text-xs text-muted tabular-nums">
                {clock(b.from)} – {clock(Math.max(b.from, to))}
              </span>
            </div>
            <div className="relative mt-1.5 h-3">
              {b.nothing ? (
                <span
                  className="absolute top-1/2 left-0 border-t-2 border-dotted border-muted"
                  style={{ width: pct(Math.max(0, to - b.from)) }}
                />
              ) : (
                b.parts.map(
                  (p) =>
                    to > p.from && (
                      <span
                        key={p.from}
                        className="absolute inset-y-0"
                        style={{ left: pct(p.from - b.from), width: pct(Math.min(to, p.to) - p.from) }}
                      >
                        <span
                          className="block h-full min-w-px rounded-[3px]"
                          style={{ background: COLOR[p.kind], marginRight: p.to < b.to ? 2 : 0 }}
                        />
                      </span>
                    ),
                )
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------
// Per hour: how much of each hour you studied, took a break or did nothing
// ---------------------------------------------------------------------

function HourBars({ r, date }: { r: Recap; date: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const first = r.parts[0].from;
  const last = r.parts[r.parts.length - 1].to;
  // At least six hours, so a short day doesn't get a few huge columns.
  const endHour = Math.min(24, Math.max(Math.ceil(last / 60), Math.floor(first / 60) + 6));
  const startHour = Math.min(Math.floor(first / 60), endHour - 6);
  const n = endHour - startHour;
  const hours = Array.from({ length: n }, (_, i) => {
    const h = startHour + i;
    const of = (k: Kind) => minutesIn(r.parts, k, h * 60, h * 60 + 60);
    return { h, study: of("study"), rest: of("break"), none: of("none") };
  });
  // Whole hours of nothing get one box together.
  const holes = r.parts
    .filter((p) => p.kind === "none")
    .map((p) => ({ ...p, a: Math.ceil(p.from / 60), b: Math.floor(p.to / 60) }))
    .filter((p) => p.b > p.a);
  const longest = r.parts
    .filter((p) => p.kind === "none")
    .reduce<Part | null>((a, p) => (!a || p.to - p.from > a.to - a.from ? p : a), null);
  const wide = n <= 12;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex gap-1.5">
          <Swatch kind="study" /> {t("Studied")}
        </span>
        <span className="flex gap-1.5">
          <Swatch kind="break" /> {t("Break")}
        </span>
        <span className="flex gap-1.5">
          <Swatch kind="none" /> {t("Nothing")}
        </span>
      </div>
      <div className="relative pl-8" onPointerLeave={() => setHover(null)}>
        <div className="relative mt-6 h-48">
          {[60, 30, 0].map((v) => (
            <div key={v} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(v / 60) * 100}%` }}>
              <span className="absolute right-full -translate-y-1/2 pr-2 text-[11px] text-muted tabular-nums">
                {v ? `${v}m` : "0"}
              </span>
            </div>
          ))}
          {holes.map((p) => (
            <div
              key={p.from}
              className="absolute inset-y-0 px-[3px]"
              style={{ left: `${((p.a - startHour) / n) * 100}%`, width: `${((p.b - p.a) / n) * 100}%` }}
            >
              <div className="flex h-full flex-col items-center justify-center overflow-hidden rounded-lg border-[1.5px] border-dashed border-muted/50 bg-hover text-center">
                <span
                  className={
                    p.b - p.a > 1 ? "text-sm font-extrabold md:text-lg" : "text-[10px] font-bold max-md:hidden"
                  }
                >
                  {formatMinutes(p.to - p.from)}
                </span>
                <span className={`text-muted ${p.b - p.a > 1 ? "text-xs" : "text-[10px] max-md:hidden"}`}>
                  {t("nothing")}
                </span>
              </div>
            </div>
          ))}
          <div className="absolute inset-0 flex">
            {hours.map((x, i) => {
              const label = `${x.h}:00 – ${x.h + 1}:00`;
              const lines = [
                [t("Studied"), x.study],
                [t("Break"), x.rest],
                [t("Nothing"), x.none],
              ].filter(([, m]) => Number(m) > 0) as [string, number][];
              return (
                <button
                  key={x.h}
                  type="button"
                  className="relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end"
                  aria-label={`${label}: ${lines.map(([l, m]) => `${l} ${formatMinutes(m)}`).join(", ") || t("Nothing")}`}
                  onPointerEnter={() => setHover(i)}
                  onClick={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  {x.study + x.rest > 0 && (
                    <span
                      className="relative flex w-[60%] max-w-6 min-w-1.5 flex-col transition-opacity"
                      style={{
                        height: `${((x.study + x.rest) / 60) * 100}%`,
                        opacity: hover === null || hover === i ? 1 : 0.45,
                      }}
                    >
                      {x.study > 0 && (
                        <span
                          className={`absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap tabular-nums md:text-xs ${wide ? "" : "max-md:hidden"}`}
                        >
                          {x.study}m
                        </span>
                      )}
                      {x.rest > 0 && (
                        <span className="rounded-t-[4px]" style={{ flex: x.rest, background: COLOR.break }} />
                      )}
                      {x.study > 0 && x.rest > 0 && <span className="h-0.5 shrink-0" />}
                      {x.study > 0 && (
                        <span
                          className={x.rest > 0 ? "" : "rounded-t-[4px]"}
                          style={{ flex: x.study, background: COLOR.study }}
                        />
                      )}
                    </span>
                  )}
                  {hover === i && lines.length > 0 && (
                    <span
                      className={`pointer-events-none absolute top-3 z-10 rounded-md border border-line bg-surface px-2.5 py-1.5 text-left text-xs whitespace-nowrap shadow-md ${i < n / 2 ? "left-full" : "right-full"}`}
                    >
                      <span className="block font-medium">{label}</span>
                      {lines.map(([l, m]) => (
                        <span key={l} className="block text-muted tabular-nums">
                          {l} {formatMinutes(m)}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-1.5 flex text-[11px] text-muted tabular-nums" aria-hidden>
          {hours.map((x, i) => (
            <span key={x.h} className={`min-w-0 flex-1 text-center ${hover === i ? "text-text" : ""}`}>
              {x.h}
              {n <= 14 && <span className="max-md:hidden">:00</span>}
            </span>
          ))}
        </div>
      </div>
      {longest && longest.to - longest.from >= 45 && (
        <p className="mt-3 text-sm">
          {t("Nothing between {from} and {to}: {time}.", {
            from: clock(longest.from),
            to: clock(longest.to),
            time: formatMinutes(longest.to - longest.from),
          })}{" "}
          {date === addDays(todayISO(), -1) && t("A good spot to use today.")}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// What's new
// ---------------------------------------------------------------------

/** The morning after the first full day with breaks, so there's something to see. */
const NEWS_FROM = new Date(2026, 11, 31, 6).getTime();

/** Once for everyone who had an account before this: a popup that says the day recap is there. */
export function RecapNews() {
  const { profile, setProfile, sessions } = useData();
  const { focusMode } = useTimer();
  const router = useRouter();
  const [now] = useState(() => Date.now());
  // One popup at a time: first the one about the study history.
  if (!profile || profile.recap_seen || !profile.history_seen || profile.onboarding_pending || focusMode) return null;
  // Without study time yesterday the recap is empty: wait for a day that has some.
  const yesterday = addDays(todayISO(new Date(now)), -1);
  if (now < NEWS_FROM || !sessions.some((s) => s.date === yesterday && !s.added)) return null;
  const seen = () => setProfile({ recap_seen: true });
  return (
    <Modal
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={18} className="shrink-0 text-accent" /> {t("New: your day recap")}
        </span>
      }
      label={t("New: your day recap")}
      onClose={seen}
      width={420}
    >
      <div className="mb-4 flex justify-center rounded-xl bg-hover p-4" aria-hidden>
        <svg viewBox="0 0 300 300" className="w-32">
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--line)" strokeWidth={W} />
          {(
            [
              ["study", 540, 640],
              ["break", 640, 670],
              ["study", 670, 780],
              ["study", 900, 1010],
              ["break", 1010, 1040],
              ["study", 1040, 1090],
              ["study", 1170, 1270],
            ] as [Kind, number, number][]
          ).map(([k, a, b]) => (
            <path key={a} d={arc(a + 2, b - 2)} fill="none" stroke={COLOR[k]} strokeWidth={W} />
          ))}
        </svg>
      </div>
      <p className="mb-2 text-sm text-muted">
        {t(
          "Stats now starts with the day before: when you studied, when you took a break and when you did nothing. Per hour shows the same day as a bar chart.",
        )}
      </p>
      <p className="mb-5 text-sm text-muted">
        {t("Breaks are remembered since 30 December, so earlier days can miss some.")}
      </p>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={seen}>
          {t("Got it")}
        </button>
        <button
          className="btn btn-primary"
          onClick={() => {
            seen();
            router.push("/stats");
          }}
        >
          {t("Show me")}
        </button>
      </div>
    </Modal>
  );
}
