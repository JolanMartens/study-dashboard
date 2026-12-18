"use client";

import { useMemo, useState } from "react";
import { useData } from "@/lib/data";
import { tagFg } from "@/lib/constants";
import { formatMinutes } from "@/lib/stats";
import { tracksLessons } from "@/lib/lessons";
import { advTime, chapterEst } from "@/lib/chapterTime";
import type { Chapter, Course, Session } from "@/lib/types";
import { t } from "@/lib/i18n";

interface Row {
  id: string;
  title: string;
  studied: number;
  planned: number;
  /** Advanced time keeping: your estimate for the chapter (to ready plus to master). */
  est: number;
}

/**
 * Time per chapter (or lesson) of one course. "Studied" comes from timers started with the play button
 * on a planned chapter; "planned" adds up the estimated times of your planner blocks.
 */
export function ChapterTime({ course, sessions, from }: { course: Course; sessions: Session[]; from: string }) {
  const { chapters, lessons, blocks, profile } = useData();
  const hasLessons = tracksLessons(course, profile) && lessons.some((l) => l.course_id === course.id);
  const [byLesson, setByLesson] = useState(false);
  const [view, setView] = useState<"bars" | "list">("bars");
  const lessonMode = hasLessons && byLesson;
  const withEst = advTime(profile) && !lessonMode;

  const { rows, loose } = useMemo(() => {
    const items = lessonMode
      ? lessons.filter((l) => l.course_id === course.id).sort((a, b) => a.sort - b.sort)
      : chapters.filter((c) => c.course_id === course.id).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    const key = (x: { chapter_id?: string | null; lesson_id?: string | null }) =>
      (lessonMode ? x.lesson_id : x.chapter_id) ?? null;
    const studied = new Map<string, number>();
    let loose = 0;
    for (const s of sessions) {
      const k = key(s);
      if (k) studied.set(k, (studied.get(k) ?? 0) + s.minutes);
      else loose += s.minutes;
    }
    const planned = new Map<string, number>();
    for (const b of blocks) {
      if (b.course_id !== course.id || b.date < from || !b.est) continue;
      const k = key(b);
      if (k) planned.set(k, (planned.get(k) ?? 0) + b.est);
    }
    const rows: Row[] = items
      .map((it) => ({
        id: it.id,
        title: it.title,
        studied: studied.get(it.id) ?? 0,
        planned: planned.get(it.id) ?? 0,
        est: withEst ? chapterEst(it as Chapter) : 0,
      }))
      .filter((r) => r.studied || r.planned || r.est);
    return { rows, loose };
  }, [lessonMode, withEst, lessons, chapters, sessions, blocks, course.id, from]);

  const word = lessonMode ? t("lesson") : t("chapter");
  const max = Math.max(1, ...rows.map((r) => Math.max(r.studied, r.planned, r.est)));
  const sorted = [...rows].sort((a, b) => b.studied - a.studied || b.planned - a.planned);
  const strong = tagFg(course.color);
  const soft = `color-mix(in srgb, ${strong} 28%, var(--surface))`;

  return (
    <div className="card mb-6 p-5">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t("Time per {word}", { word: word })}</h2>
        <div className="ml-auto flex items-center gap-2">
          {hasLessons && (
            <Toggle
              options={[
                [false, t("Chapters")],
                [true, t("Lessons")],
              ]}
              value={byLesson}
              onChange={setByLesson}
            />
          )}
          <Toggle
            options={[
              ["bars", t("Bars")],
              ["list", t("List")],
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">
        {t(
          "Studied time counts when you start the timer with the play button on a planned {word} in My Day, or work on it in a study room. Planned is the estimated time of your planner blocks{v}.",
          { word: word, v: withEst ? t(", and the line is your own estimate for the chapter") : "" },
        )}
      </p>

      {rows.length === 0 ? (
        <p className="rounded-md bg-hover px-3 py-4 text-center text-sm text-muted">
          {t("No time per {word} yet. Plan a {word2} in My Day and press its play button to start counting.", {
            word: word,
            word2: word,
          })}
        </p>
      ) : view === "bars" ? (
        <>
          <div className="mb-3 flex gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: strong }} /> {t("Studied")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: soft }} /> {t("Planned")}
            </span>
            {withEst && (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-0.5 rounded-sm bg-text" /> {t("Estimate")}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {sorted.map((r) => (
              <div
                key={r.id}
                className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 rounded-md text-sm hover:bg-hover sm:grid-cols-[minmax(0,14rem)_1fr_auto]"
                title={t("{title}: {formatMinutes} studied{v}{v2}", {
                  title: r.title,
                  formatMinutes: formatMinutes(r.studied),
                  v: r.planned ? t(", {formatMinutes} planned", { formatMinutes: formatMinutes(r.planned) }) : "",
                  v2: r.est ? t(", estimate {formatMinutes}", { formatMinutes: formatMinutes(r.est) }) : "",
                })}
              >
                <span className="truncate">{r.title}</span>
                <div className="relative h-4">
                  {r.planned > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 rounded-r"
                      style={{ width: `${(r.planned / max) * 100}%`, background: soft }}
                    />
                  )}
                  {r.studied > 0 && (
                    <div
                      className="absolute inset-y-[3px] left-0 rounded-r"
                      style={{ width: `${(r.studied / max) * 100}%`, background: strong }}
                    />
                  )}
                  {r.est > 0 && (
                    <div
                      className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-sm bg-text"
                      style={{ left: `${(r.est / max) * 100}%` }}
                    />
                  )}
                </div>
                <span className="w-16 text-right tabular-nums">
                  {r.studied ? formatMinutes(r.studied) : "–"}
                  {r.est > 0 && (
                    <span className="block text-[11px] leading-3 text-muted">
                      {t("of {formatMinutes}", { formatMinutes: formatMinutes(r.est) })}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="w-1/2 py-1.5 font-medium capitalize">{word}</th>
              <th className="py-1.5 text-right font-medium">{t("Studied")}</th>
              <th className="py-1.5 text-right font-medium">{t("Planned")}</th>
              {withEst && <th className="py-1.5 text-right font-medium">{t("Estimate")}</th>}
              <th className="hidden py-1.5 text-right font-medium sm:table-cell">
                {withEst ? t("Left") : t("Difference")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const diff = r.planned ? r.studied - r.planned : null;
              const left = r.est ? r.est - r.studied : null;
              return (
                <tr key={r.id} className="border-b border-line/60">
                  <td className="max-w-0 truncate py-1.5 pr-2">{r.title}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.studied ? formatMinutes(r.studied) : "–"}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">
                    {r.planned ? formatMinutes(r.planned) : "–"}
                  </td>
                  {withEst && (
                    <td className="py-1.5 text-right tabular-nums text-muted">{r.est ? formatMinutes(r.est) : "–"}</td>
                  )}
                  <td className="hidden py-1.5 text-right tabular-nums text-muted sm:table-cell">
                    {withEst
                      ? left == null
                        ? "–"
                        : left > 0
                          ? formatMinutes(left)
                          : t("{formatMinutes} over", { formatMinutes: formatMinutes(-left) })
                      : diff == null || !r.studied
                        ? "–"
                        : `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${formatMinutes(Math.abs(diff))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {loose > 0 && (
        <p className="mt-3 text-xs text-muted">
          {t(
            "{formatMinutes} of study time for this course isn't linked to a {word} (from before, or a timer started without the plan).",
            { formatMinutes: formatMinutes(loose), word: word },
          )}
        </p>
      )}
    </div>
  );
}

function Toggle<T>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md border border-line p-0.5">
      {options.map(([v, label]) => (
        <button
          key={label}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`rounded px-2.5 py-1 text-sm ${value === v ? "bg-hover font-medium" : "text-muted"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
