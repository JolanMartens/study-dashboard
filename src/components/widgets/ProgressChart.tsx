"use client";

import { useState } from "react";
import { CHAPTER_STATUSES } from "@/lib/constants";
import { LESSON_STATUSES } from "@/lib/lessons";
import type { Chapter, Course, Lesson } from "@/lib/types";
import { Icon } from "../Icon";
import { useData } from "@/lib/data";
import { advTime, progressInTime, shortHours, studiedByChapter, timeSplit } from "@/lib/chapterTime";
import { formatMinutes } from "@/lib/stats";
import { t } from "@/lib/i18n";

export type ProgressShow = "chapters" | "lessons" | "both";

type Seg = { key: string; label: string; color: string };
// Stacked from the bottom: what's furthest along sits at the base.
const CH_SEGS: Seg[] = (["mastered", "ready", "active", "todo"] as const).map((s) => ({
  key: s,
  label: CHAPTER_STATUSES.find((x) => x.id === s)!.label,
  color: `var(--st-${s})`,
}));
const LS_SEGS: Seg[] = [...LESSON_STATUSES].reverse().map((s) => ({
  key: s.id,
  label: s.label,
  color: `var(--st-${s.palette})`,
}));

type Bar = { kind: "chapters" | "lessons"; counts: Record<string, number>; total: number; missing?: number };
type Row = { course: Course; bars: Bar[] };

const segsOf = (kind: Bar["kind"]) => (kind === "chapters" ? CH_SEGS : LS_SEGS);

/**
 * Stacked bar per course: how far your chapters (to do, active, ready, mastered) and/or
 * lessons (to do, done, reviewed) are. With both, each course gets two bars side by side.
 */
export function ProgressChart({
  courses,
  chapters,
  lessons = [],
  show = "chapters",
}: {
  courses: Course[];
  chapters: Chapter[];
  lessons?: Lesson[];
  show?: ProgressShow;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const { profile, setProfile, sessions } = useData();
  const adv = advTime(profile) && show !== "lessons";
  // Advanced time keeping: chapters weighed by their estimated time (lessons have no estimates, so they step aside).
  const inTime = adv && progressInTime(profile);
  const kinds: Bar["kind"][] = inTime ? ["chapters"] : show === "both" ? ["chapters", "lessons"] : [show];
  const studied = inTime ? studiedByChapter(sessions) : null;
  const fmt = (n: number) => (inTime ? shortHours(n) : String(n));

  const rows: Row[] = courses.map((course) => ({
    course,
    bars: kinds.map((kind) => {
      if (studied) {
        const t = timeSplit(
          chapters.filter((c) => c.course_id === course.id),
          studied,
        );
        return {
          kind,
          counts: { mastered: t.mastered, ready: t.ready, active: t.active, todo: t.todo },
          total: t.total,
          missing: t.missing,
        };
      }
      const list: { status: string }[] =
        kind === "chapters"
          ? chapters.filter((c) => c.course_id === course.id)
          : lessons.filter((l) => l.course_id === course.id);
      const counts: Record<string, number> = {};
      segsOf(kind).forEach((s) => (counts[s.key] = 0));
      list.forEach((x) => counts[x.status]++);
      return { kind, counts, total: list.length };
    }),
  }));
  const max = Math.max(1, ...rows.flatMap((r) => r.bars.map((b) => b.total)));
  const H = 160;
  const both = kinds.length > 1;

  const missing = rows.reduce((n, r) => n + (r.bars[0]?.missing ?? 0), 0);
  const unitSwitch = adv && (
    <div className="flex rounded-md border border-line p-px">
      {(
        [
          [false, t("Chapters")],
          [true, t("Time")],
        ] as const
      ).map(([t, label]) => (
        <button
          key={label}
          onClick={() => setProfile({ progress_unit: t ? "time" : "chapters" })}
          aria-pressed={inTime === t}
          className={`rounded px-1.5 py-px ${inTime === t ? "bg-hover font-medium text-text" : "hover:text-text"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (!rows.length)
    return <p className="py-6 text-center text-sm text-muted">{t("No courses in this semester yet.")}</p>;

  const legend = (kind: Bar["kind"]) => (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {both && <span className="font-medium text-text capitalize">{t(kind)}</span>}
      {[...segsOf(kind)].reverse().map((s) => (
        <span key={s.key} className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </span>
  );

  return (
    <div>
      <div className="mb-3 flex items-start gap-3 text-xs text-muted">
        <div className="flex flex-col gap-1">
          {kinds.map((k) => (
            <div key={k}>{legend(k)}</div>
          ))}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {unitSwitch}
          <button className="underline-offset-2 hover:underline" onClick={() => setShowTable((t) => !t)}>
            {showTable ? t("Chart") : t("Table")}
          </button>
        </div>
      </div>
      {inTime && (
        <p className="-mt-1 mb-2 text-[11px] text-muted">
          {missing
            ? t("Estimated hours per course. {missing} {v} no time estimate yet (the clock on a chapter).", {
                missing: missing,
                v: missing === 1 ? t("chapter has") : t("chapters have"),
              })
            : t("Estimated hours per course. Active counts the time you studied on a chapter.")}
        </p>
      )}
      {both && !showTable && (
        <p className="-mt-1 mb-2 text-[11px] text-muted">{t("Left bar: chapters. Right bar (striped): lessons.")}</p>
      )}

      {showTable ? (
        kinds.map((kind) => (
          <table key={kind} className="mb-3 w-full text-xs">
            <thead className="text-muted">
              <tr>
                <th className="py-1 text-left font-normal capitalize">{both ? t(kind) : t("Course")}</th>
                {[...segsOf(kind)].reverse().map((s) => (
                  <th key={s.key} className="py-1 text-right font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const bar = r.bars.find((b) => b.kind === kind)!;
                return (
                  <tr key={r.course.id} className="border-t border-line">
                    <td className="max-w-[120px] truncate py-1">
                      <Icon value={r.course.icon} size={13} className="mr-1 align-[-2px]" />
                      {r.course.name}
                    </td>
                    {[...segsOf(kind)].reverse().map((s) => (
                      <td key={s.key} className="py-1 text-right tabular-nums">
                        {fmt(bar.counts[s.key])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))
      ) : (
        <div className="relative">
          <div className="flex items-end justify-around gap-2 border-b border-line" style={{ height: H + 18 }}>
            {rows.map((r, i) => {
              const active = hover === r.course.id;
              return (
                <div
                  key={r.course.id}
                  className={`relative flex h-full flex-1 cursor-default items-end justify-center gap-[3px] ${
                    both ? "max-w-[44px]" : "max-w-[36px]"
                  }`}
                  onMouseEnter={() => setHover(r.course.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  {r.bars.map((bar) => (
                    <div key={bar.kind} className="flex h-full flex-1 flex-col items-center justify-end">
                      <span className="mb-1 text-[11px] tabular-nums text-muted">
                        {bar.total ? fmt(bar.total) : ""}
                      </span>
                      <div
                        className={`flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px] ${
                          both ? "max-w-[16px]" : "max-w-[22px]"
                        }`}
                        style={{ height: (bar.total / max) * H, opacity: hover && !active ? 0.5 : 1 }}
                      >
                        {segsOf(bar.kind).map((s) =>
                          bar.counts[s.key] ? (
                            <div
                              key={s.key}
                              style={{
                                flexGrow: bar.counts[s.key],
                                flexBasis: 0,
                                background:
                                  both && bar.kind === "lessons"
                                    ? `repeating-linear-gradient(135deg, ${s.color} 0 4px, color-mix(in srgb, ${s.color} 70%, white) 4px 6px)`
                                    : s.color,
                              }}
                            />
                          ) : null,
                        )}
                      </div>
                    </div>
                  ))}
                  {active && (
                    <div
                      className={`pointer-events-none absolute bottom-full z-20 mb-1 w-44 rounded-md border border-line bg-surface p-2 text-xs shadow-lg ${
                        // Open towards the middle of the chart so the edges never push it off screen.
                        i < rows.length / 3
                          ? "left-0"
                          : i >= (rows.length * 2) / 3
                            ? "right-0"
                            : "left-1/2 -translate-x-1/2"
                      }`}
                    >
                      <div className="mb-1 font-medium">
                        <Icon value={r.course.icon} size={13} className="mr-1 align-[-2px]" />
                        {r.course.name}
                      </div>
                      {r.bars.map((bar) => (
                        <div key={bar.kind} className={both ? "mt-1" : ""}>
                          {both && <div className="text-[10px] font-medium text-muted uppercase">{bar.kind}</div>}
                          {[...segsOf(bar.kind)].reverse().map((s) => (
                            <div key={s.key} className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                              <span className="text-muted">{s.label}</span>
                              <span className="ml-auto tabular-nums">
                                {inTime ? formatMinutes(bar.counts[s.key]) : bar.counts[s.key]}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-around gap-2">
            {rows.map((r) => (
              <div
                key={r.course.id}
                className={`flex-1 text-center text-base ${both ? "max-w-[44px]" : "max-w-[36px]"}`}
                title={r.course.name}
              >
                <Icon value={r.course.icon} size={16} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
