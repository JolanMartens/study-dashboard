"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { useData } from "@/lib/data";
import { frontWindow } from "../ui";
import { efficiencyColor, formatMinutes } from "@/lib/stats";
import type { SessionLink } from "@/lib/types";
import { splitMinutes, type DayTime } from "@/lib/dayTime";
import { shortDate, todayISO } from "@/lib/dates";
import { onSharedChange, readShared, writeShared } from "@/lib/tabStore";
import { dateLocale, t, tx } from "@/lib/i18n";

/**
 * When a focus block, the stopwatch or a study room session ends, a small window asks for the
 * time you really studied (the timer keeps running when you walk away) and, if you like, how well
 * it went (efficiency, 0-100%). Turn it off in Settings > Timer; then sessions save straight away.
 */

type Source = "pomodoro" | "stopwatch" | "room";
interface Pending {
  id: string;
  minutes: number;
  courseId: string | null;
  source: Source;
  endedAt: string;
  /** The days it was studied on, so a session past midnight counts for both. */
  days?: DayTime[];
  /** The planned chapter or lesson the timer was started for (play button in My Day). */
  link?: SessionLink | null;
}
type SaveFn = (
  minutes: number,
  courseId: string | null,
  source: Source,
  link?: SessionLink | null,
  /** The days the time was studied on. */
  days?: DayTime[],
  /** Names this piece of time, so two windows that both see it end save it once. */
  key?: string,
) => void;

const STORE = "session-review";
/** Where older versions kept it: every window wrote its own list over the others'. */
const OLD_STORE = "session-review-queue";
/** The last pieces of time that came by (their keys). */
const SEEN_STORE = "session-review-seen";
function seenBefore(key: string) {
  const seen = readShared<string[]>(SEEN_STORE, []);
  if (seen.includes(key)) return true;
  writeShared(SEEN_STORE, [key, ...seen].slice(0, 50));
  return false;
}
/** Sessions waiting for you, including ones an older version left behind. */
function readQueue(): Pending[] {
  const list = readShared<Pending[]>(STORE, []);
  const old = readShared<Pending[]>(OLD_STORE, []).filter((p) => !seenBefore(p.id));
  if (!old.length) return list;
  writeShared(OLD_STORE, []);
  writeShared(STORE, [...list, ...old]);
  return [...list, ...old];
}
/** When you stopped studying: a paused timer can be saved much later. */
const endOf = (days?: DayTime[]) => days?.at(-1)?.end ?? Date.now();
/** A waiting session's minutes per day. */
const partsOf = (p: Pending, minutes: number) => splitMinutes(minutes, p.days, new Date(p.endedAt).getTime());
const Ctx = createContext<SaveFn | null>(null);

/** Remembers a break for the recaps. Every window sees the same break end; it's saved once. */
export function useSaveBreak() {
  const { addBreak } = useData();
  return useCallback(
    (from: number, to: number) => {
      if (to > from && !seenBefore(`break:${Math.round(from / 1000)}`)) addBreak(from, to);
    },
    [addBreak],
  );
}

/** Saves study time from a timer: through the review window when it's on, straight away otherwise. */
export function useSaveSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSaveSession must be used inside <SessionReviewProvider>");
  return v;
}

export const EFFICIENCY_WORDS = [
  { min: 0, label: t("Barely focused") },
  { min: 20, label: t("Lots of distractions") },
  { min: 40, label: t("So-so") },
  { min: 60, label: t("Pretty good") },
  { min: 80, label: t("In the zone") },
];
export const efficiencyWord = (pct: number) => [...EFFICIENCY_WORDS].reverse().find((w) => pct >= w.min)!;

export function SessionReviewProvider({ children }: { children: React.ReactNode }) {
  const { profile, addSession, setLive } = useData();
  const review = profile?.session_review !== false;
  const reviewRef = useRef(review);
  useEffect(() => {
    reviewRef.current = review;
  }, [review]);

  // Kept in this browser so a refresh doesn't lose a session that's waiting for you. All windows share the list.
  const [queue, setQueue] = useState<Pending[]>(readQueue);
  const change = useCallback((fn: (q: Pending[]) => Pending[]) => {
    const next = fn(readShared<Pending[]>(STORE, []));
    writeShared(STORE, next);
    setQueue(next);
  }, []);
  useEffect(() => onSharedChange([STORE], () => setQueue(readShared<Pending[]>(STORE, []))), []);

  // Waiting in the window still counts on the leaderboard, until you save it (maybe with less time) or throw it away.
  useEffect(() => {
    const days = queue.flatMap((p) => partsOf(p, p.minutes).map((d) => ({ date: d.date, ms: d.minutes * 60000 })));
    setLive("review", { ms: days.reduce((a, d) => a + d.ms, 0), days, since: null, until: null });
  }, [queue, setLive]);

  const save = useCallback<SaveFn>(
    (minutes, courseId, source, link, days, key) => {
      if (minutes < 1 || (key && seenBefore(key))) return;
      if (!reviewRef.current) return addSession(minutes, courseId, null, link, { days, endedAt: endOf(days) });
      change((q) => [
        ...q,
        {
          id: Math.random().toString(36).slice(2),
          minutes: Math.round(minutes),
          courseId,
          source,
          endedAt: new Date(endOf(days)).toISOString(),
          days,
          link: link ?? null,
        },
      ]);
    },
    [addSession, change],
  );

  const current = queue[0];
  const done = (id: string) => change((q) => q.filter((p) => p.id !== id));

  return (
    <Ctx.Provider value={save}>
      {children}
      {current && (
        <ReviewDialog
          key={current.id}
          pending={current}
          rate={profile?.session_efficiency !== false}
          left={queue.length - 1}
          onSave={(minutes, courseId, efficiency) => {
            const when = { days: current.days, endedAt: new Date(current.endedAt).getTime() };
            if (minutes >= 1) addSession(minutes, courseId, efficiency, current.link, when);
            done(current.id);
          }}
          onDiscard={() => done(current.id)}
        />
      )}
    </Ctx.Provider>
  );
}

const CUTS = [5, 10, 15, 30, 60];

function ReviewDialog({
  pending,
  rate,
  left,
  onSave,
  onDiscard,
}: {
  pending: Pending;
  rate: boolean;
  left: number;
  onSave: (minutes: number, courseId: string | null, efficiency: number | null) => void;
  onDiscard: () => void;
}) {
  const { courses } = useData();
  const [minutes, setMinutes] = useState(pending.minutes);
  const [courseId, setCourseId] = useState(pending.courseId);
  const [eff, setEff] = useState<number | null>(null);
  const max = Math.max(pending.minutes, minutes, 1);
  const self = useRef<HTMLDivElement>(null);
  const saveRef = useRef(() => onSave(minutes, courseId, eff));
  useEffect(() => {
    saveRef.current = () => onSave(minutes, courseId, eff);
  });

  // Escape keeps the session as it is now, so nothing gets lost by accident.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The QR code can be open over this one: then Escape is for that.
      if (e.key === "Escape" && frontWindow() === self.current) saveRef.current();
    };
    // Before the QR code handles it (capture), or that would be gone already when we look for it.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const what =
    pending.source === "stopwatch" ? t("Stopwatch") : pending.source === "room" ? t("Study room") : t("Focus block");
  const ended = new Date(pending.endedAt).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });
  // Studied past midnight, or saved on a later day: show which day gets what.
  const parts = partsOf(pending, minutes);
  const showDays = parts.length > 1 || (parts.length === 1 && parts[0].date !== todayISO());
  const word = eff != null ? efficiencyWord(eff) : null;

  return (
    <div
      ref={self}
      data-modal-open
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30 sm:items-start sm:p-4 sm:pt-[12vh]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-review-title"
        className="modal-panel w-full max-w-[440px] overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:rounded-xl"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 id="session-review-title" className="text-lg font-semibold">
            {t("How long did you really study?")}
          </h2>
          <button className="icon-btn" onClick={() => saveRef.current()} aria-label={t("Close and save")}>
            <X size={18} />
          </button>
        </div>
        <p className="mb-4 text-sm text-muted">
          {tx("{what} ended at {ended} after {formatMinutes}. Take off the time you were away.{v}", {
            what: what,
            ended: ended,
            formatMinutes: formatMinutes(pending.minutes),
            v: left > 0 && t(" {left} more after this one.", { left: left }),
          })}
        </p>

        <div className="mb-2 flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="number"
              className="input w-20 py-1 text-center text-base font-semibold tabular-nums"
              min={0}
              max={24 * 60}
              value={minutes}
              onChange={(e) => setMinutes(Math.max(0, Math.min(24 * 60, Math.round(Number(e.target.value) || 0))))}
              aria-label={t("Minutes studied")}
            />
            {t("min")}
          </label>
          <span className="text-sm font-medium tabular-nums">= {formatMinutes(minutes)}</span>
          {minutes !== pending.minutes && (
            <button
              className="ml-auto flex items-center gap-1 text-xs text-muted hover:text-text"
              onClick={() => setMinutes(pending.minutes)}
            >
              <RotateCcw size={12} /> {t("Timer's time")}
            </button>
          )}
        </div>
        <input
          type="range"
          className="mb-2 w-full accent-[var(--accent)]"
          min={0}
          max={max}
          step={1}
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          aria-label={t("Minutes studied")}
        />
        <div className="mb-4 flex flex-wrap gap-1">
          {CUTS.filter((c) => c < pending.minutes).map((c) => (
            <button
              key={c}
              className="rounded-md border border-line px-2 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
              onClick={() => setMinutes((m) => Math.max(0, m - c))}
            >
              −{c >= 60 ? "1h" : `${c}m`}
            </button>
          ))}
        </div>

        {showDays && (
          <p className="mb-4 text-sm text-muted" aria-live="polite">
            {t("Counts for {days}", {
              days: parts.map((p) => `${shortDate(p.date)}: ${formatMinutes(p.minutes)}`).join(" · "),
            })}
          </p>
        )}

        {pending.link ? (
          <div className="mb-4 flex items-center gap-2 text-sm">
            <span className="w-16 shrink-0 text-muted">{t("For")}</span>
            <span className="min-w-0 truncate font-medium" title={t("Started from your plan, so it counts for this")}>
              {pending.link.label}
            </span>
          </div>
        ) : (
          courses.length > 0 && (
            <label className="mb-4 flex items-center gap-2 text-sm">
              <span className="w-16 shrink-0 text-muted">{t("Course")}</span>
              <select
                className="input py-1 text-sm"
                value={courseId ?? ""}
                onChange={(e) => setCourseId(e.target.value || null)}
              >
                <option value="">{t("No course")}</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )
        )}

        {rate && (
          <div className="mb-5">
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-medium">{t("How efficient was it?")}</span>
              {eff != null ? (
                <span className="font-semibold tabular-nums" style={{ color: efficiencyColor(eff) }}>
                  {eff}% · {word!.label}
                </span>
              ) : (
                <span className="text-xs text-muted">{t("Drag to rate")}</span>
              )}
            </div>
            <input
              type="range"
              className={`eff-slider w-full ${eff == null ? "eff-unset" : ""}`}
              min={0}
              max={100}
              step={5}
              value={eff ?? 50}
              onChange={(e) => setEff(Number(e.target.value))}
              onClick={(e) => eff == null && setEff(Number((e.target as HTMLInputElement).value))}
              aria-label={t("Study efficiency in percent")}
            />
            <div className="mt-0.5 flex justify-between text-[11px] text-muted">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button className="btn text-muted" onClick={onDiscard} title={t("Throw this session away")}>
            <Trash2 size={14} /> {t("Don't save")}
          </button>
          <button className="btn btn-primary ml-auto" onClick={() => saveRef.current()} disabled={minutes < 1}>
            <Check size={14} /> {t("Save {formatMinutes}", { formatMinutes: formatMinutes(minutes) })}
          </button>
        </div>
      </div>
    </div>
  );
}
