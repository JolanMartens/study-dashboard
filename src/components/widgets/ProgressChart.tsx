"use client";

import { useState } from "react";
import { CHAPTER_STATUSES } from "@/lib/constants";
import type { Chapter, ChapterStatus, Course } from "@/lib/types";
import { Icon } from "../Icon";

// Stacked from the bottom: what's furthest along sits at the base.
const STACK: ChapterStatus[] = ["mastered", "ready", "active", "todo"];
const label = (s: ChapterStatus) => CHAPTER_STATUSES.find((x) => x.id === s)!.label;

type Row = {
  course: Course;
  counts: Record<ChapterStatus, number>;
  total: number;
};

/** Stacked bar per course: how many chapters are to-do, active, ready and mastered. */
export function ProgressChart({ courses, chapters }: { courses: Course[]; chapters: Chapter[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  const rows: Row[] = courses.map((course) => {
    const list = chapters.filter((c) => c.course_id === course.id);
    const counts = { todo: 0, active: 0, ready: 0, mastered: 0 } as Record<ChapterStatus, number>;
    list.forEach((c) => counts[c.status]++);
    return { course, counts, total: list.length };
  });
  const max = Math.max(1, ...rows.map((r) => r.total));
  const H = 160;

  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">No courses in this semester yet.</p>;

  return (
    <div>
      {/* Legend */}
      <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {[...STACK].reverse().map((s) => (
          <span key={s} className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: `var(--st-${s})` }} />
            {label(s)}
          </span>
        ))}
        <button className="ml-auto underline-offset-2 hover:underline" onClick={() => setShowTable((t) => !t)}>
          {showTable ? "Chart" : "Table"}
        </button>
      </div>

      {showTable ? (
        <table className="w-full text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-1 text-left font-normal">Course</th>
              {[...STACK].reverse().map((s) => (
                <th key={s} className="py-1 text-right font-normal">
                  {label(s)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.course.id} className="border-t border-line">
                <td className="max-w-[120px] truncate py-1">
                  <Icon value={r.course.icon} size={13} className="mr-1 align-[-2px]" />
                  {r.course.name}
                </td>
                {[...STACK].reverse().map((s) => (
                  <td key={s} className="py-1 text-right tabular-nums">
                    {r.counts[s]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <div className="flex items-end justify-around gap-2 border-b border-line" style={{ height: H + 18 }}>
            {rows.map((r, i) => {
              const barH = (r.total / max) * H;
              const active = hover === r.course.id;
              return (
                <div
                  key={r.course.id}
                  className="relative flex h-full max-w-[36px] flex-1 cursor-default flex-col items-center justify-end"
                  onMouseEnter={() => setHover(r.course.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  <span className="mb-1 text-[11px] tabular-nums text-muted">{r.total || ""}</span>
                  <div
                    className="flex w-full max-w-[22px] flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]"
                    style={{
                      height: barH,
                      opacity: hover && !active ? 0.5 : 1,
                    }}
                  >
                    {STACK.map((s) =>
                      r.counts[s] ? (
                        <div
                          key={s}
                          style={{
                            flexGrow: r.counts[s],
                            flexBasis: 0,
                            background: `var(--st-${s})`,
                          }}
                        />
                      ) : null,
                    )}
                  </div>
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
                      {[...STACK].reverse().map((s) => (
                        <div key={s} className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-sm" style={{ background: `var(--st-${s})` }} />
                          <span className="text-muted">{label(s)}</span>
                          <span className="ml-auto tabular-nums">{r.counts[s]}</span>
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
              <div key={r.course.id} className="max-w-[36px] flex-1 text-center text-base" title={r.course.name}>
                <Icon value={r.course.icon} size={16} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
