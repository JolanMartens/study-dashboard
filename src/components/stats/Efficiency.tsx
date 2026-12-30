"use client";

import { useEffect, useState } from "react";
import { avgEfficiency, efficiencyColor, formatMinutes } from "@/lib/stats";
import type { Session } from "@/lib/types";
import { t } from "@/lib/i18n";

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
/** Hours or weekdays with less rated time than this are left out of "best" and "worst". */
const MIN_MINUTES = 30;

type Bucket = { minutes: number; eff: number | null };

/** Rated minutes and their average efficiency per clock hour (a session is spread over the hours it covered). */
function effByHour(sessions: Session[]): Bucket[] {
  const w = new Array(24).fill(0) as number[];
  const e = new Array(24).fill(0) as number[];
  for (const s of sessions) {
    if (s.efficiency == null || s.added) continue;
    const end = new Date(s.ended_at).getTime();
    let t = end - s.minutes * 60000;
    while (t < end - 1) {
      const d = new Date(t);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const until = Math.min(end, next);
      const m = (until - t) / 60000;
      w[d.getHours()] += m;
      e[d.getHours()] += m * s.efficiency;
      t = until;
    }
  }
  return w.map((m, i) => ({ minutes: m, eff: m ? e[i] / m : null }));
}

function effByWeekday(sessions: Session[]): Bucket[] {
  const w = new Array(7).fill(0) as number[];
  const e = new Array(7).fill(0) as number[];
  for (const s of sessions) {
    if (s.efficiency == null) continue;
    const i = (new Date(s.date + "T12:00").getDay() + 6) % 7;
    w[i] += s.minutes;
    e[i] += s.minutes * s.efficiency;
  }
  return w.map((m, i) => ({ minutes: m, eff: m ? e[i] / m : null }));
}

const partOfDay = (h: number) =>
  h < 6 ? t("at night") : h < 12 ? t("in the morning") : h < 18 ? t("in the afternoon") : t("in the evening");

/**
 * Your own efficiency ratings (from the window after a session) on the Stats page: the average,
 * how much "effective" study time that is, and when in the day or week you study best.
 */
export function EfficiencyCard({ sessions, allMinutes }: { sessions: Session[]; allMinutes: number[] }) {
  const [mode, setMode] = useState<"hour" | "day">("hour");
  // Kept in state instead of a CSS hover, which does nothing on touch screens. A mouse shows a bar's info while
  // it's over the bar; a tap shows it until you tap somewhere else.
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (hover === null) return;
    const close = (e: PointerEvent) => e.pointerType === "touch" && setHover(null);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [hover]);
  const rated = sessions.filter((s) => s.efficiency != null);
  if (!rated.length)
    return (
      <div className="card mt-6 p-5">
        <h2 className="mb-1 font-semibold">{t("Study efficiency")}</h2>
        <p className="text-sm text-muted">
          {t(
            "Rate how well a session went in the window that opens when a focus block or the stopwatch ends. Your ratings show up here: when you study best, and how much of your time was really effective. Turn it on or off in Settings > Timer.",
          )}
        </p>
      </div>
    );

  const avg = avgEfficiency(rated)!;
  const ratedMin = rated.reduce((a, s) => a + s.minutes, 0);
  const effective = rated.reduce((a, s) => a + (s.minutes * s.efficiency!) / 100, 0);
  const buckets = mode === "hour" ? effByHour(rated) : effByWeekday(rated);
  const label = (i: number) => (mode === "hour" ? `${i}:00` : WEEKDAYS_LONG[i]);
  const usable = buckets.map((b, i) => ({ ...b, i })).filter((b) => b.eff != null && b.minutes >= MIN_MINUTES);
  const best = usable.length > 1 ? usable.reduce((a, b) => (b.eff! > a.eff! ? b : a)) : null;
  const worst = usable.length > 1 ? usable.reduce((a, b) => (b.eff! < a.eff! ? b : a)) : null;

  // "You study most in the evening, but that's when you're least efficient."
  let insight: string | null = null;
  if (mode === "hour" && best && worst && best.i !== worst.i) {
    const most = allMinutes.indexOf(Math.max(...allMinutes));
    insight = t("You're most efficient around {label} ({v}%) and least around {label2} ({v2}%).", {
      label: label(best.i),
      v: Math.round(best.eff!),
      label2: label(worst.i),
      v2: Math.round(worst.eff!),
    });
    const atMost = buckets[most];
    if (atMost?.eff != null && atMost.eff < avg - 8)
      insight += ` You study the most ${partOfDay(most)}, but your efficiency is lower then.`;
  } else if (mode === "day" && best && worst && best.i !== worst.i) {
    insight = t("{v} is your most efficient day ({v2}%), {v3} the least ({v4}%).", {
      v: WEEKDAYS_LONG[best.i],
      v2: Math.round(best.eff!),
      v3: WEEKDAYS_LONG[worst.i],
      v4: Math.round(worst.eff!),
    });
  }

  const shown =
    mode === "hour"
      ? buckets.map((b, i) => ({ ...b, i })).filter((b) => b.i >= 6 || b.minutes > 0)
      : buckets.map((b, i) => ({ ...b, i }));

  return (
    <div className="card mt-6 p-5">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t("Study efficiency")}</h2>
        <div className="ml-auto flex rounded-md border border-line p-0.5">
          {(["hour", "day"] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m);
                setHover(null);
              }}
              className={`rounded px-2.5 py-1 text-sm ${mode === m ? "bg-hover font-medium" : "text-muted"}`}
            >
              {m === "hour" ? t("By hour") : t("By weekday")}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">
        {insight ?? t("Your own ratings after each session. Rate a few more to see when you study best.")}
      </p>

      <div className="mb-5 grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-line p-3">
          <div className="text-xs text-muted">{t("Average")}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums" style={{ color: efficiencyColor(avg) }}>
            {Math.round(avg)}%
          </div>
        </div>
        <div className="rounded-lg border border-line p-3">
          <div className="text-xs text-muted">{t("Effective time")}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{formatMinutes(effective)}</div>
          <div className="text-xs text-muted">
            {t("of {formatMinutes} rated", { formatMinutes: formatMinutes(ratedMin) })}
          </div>
        </div>
        <div className="rounded-lg border border-line p-3">
          <div className="text-xs text-muted">{t("Rated sessions")}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{rated.length}</div>
          <div className="text-xs text-muted">{t("of {length}", { length: sessions.length })}</div>
        </div>
      </div>

      <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={t("Average efficiency per period")}>
        {shown.map((b, pos) => (
          <div
            key={b.i}
            className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            onPointerEnter={(e) => e.pointerType !== "touch" && setHover(b.i)}
            onPointerLeave={(e) => e.pointerType !== "touch" && setHover(null)}
            onClick={() => setHover(b.i)}
          >
            {b.eff != null ? (
              <div
                className="w-full max-w-9 rounded-t"
                style={{
                  height: `${Math.max(4, b.eff)}%`,
                  background: efficiencyColor(b.eff),
                  opacity: b.minutes >= MIN_MINUTES ? 1 : 0.45,
                }}
              />
            ) : (
              <div className="h-[3px] w-full max-w-9 rounded bg-hover" />
            )}
            {hover === b.i && (
              <div
                className={`pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-line bg-surface px-2 py-1 text-xs shadow-md ${pos < shown.length / 4 ? "max-md:left-0" : pos >= (shown.length * 3) / 4 ? "max-md:right-0" : ""}`}
              >
                <div className="font-medium">{mode === "hour" ? `${b.i}:00 – ${b.i + 1}:00` : WEEKDAYS_LONG[b.i]}</div>
                <div className="text-muted">
                  {b.eff != null
                    ? t("{round}% over {formatMinutes}", {
                        round: Math.round(b.eff),
                        formatMinutes: formatMinutes(b.minutes),
                      })
                    : t("Nothing rated")}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] text-[10px] text-muted">
        {shown.map((b) => (
          <span key={b.i} className="min-w-0 flex-1 text-center">
            {mode === "hour" ? (b.i % 3 === 0 ? b.i : "") : WEEKDAYS[b.i]}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {t("Faded bars have less than {MIN_MINUTES} minutes rated.", { MIN_MINUTES: MIN_MINUTES })}
      </p>
    </div>
  );
}
