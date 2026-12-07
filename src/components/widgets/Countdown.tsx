"use client";

import { useEffect, useState } from "react";
import { parseISO } from "@/lib/dates";

const DAY = 86400000;

/**
 * Semester countdown, rebuilt from the Countdown embed:
 * weeks + days left, one progress segment per week, start / percent / end below.
 * `end` is the last day of the semester and counts as a full day.
 */
export function CountdownView({
  title,
  start,
  end,
  bg = "#3b82f6",
  color = "#ffffff",
}: {
  title?: string;
  start: string;
  end: string;
  bg?: string;
  color?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const START = parseISO(start).getTime();
  const END = parseISO(end).getTime() + DAY; // start of the day after the last day
  const total = Math.max(END - START, DAY);
  const elapsed = Math.min(Math.max(now - START, 0), total);
  const pct = (elapsed / total) * 100;
  const daysLeft = Math.floor(Math.max(END - now, 0) / DAY);
  const weeks = Math.floor(daysLeft / 7);
  const days = daysLeft % 7;
  const totalDays = total / DAY;
  const nWeeks = Math.ceil(totalDays / 7);
  const elapsedDays = elapsed / DAY;

  const fmt = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const muted = `color-mix(in srgb, ${color} 75%, transparent)`;
  const track = `color-mix(in srgb, ${color} 28%, transparent)`;

  return (
    <div className="rounded-xl px-4 py-5 text-center" style={{ background: bg, color }}>
      {title && (
        <div className="mb-2 text-[13px] uppercase tracking-[.08em]" style={{ color: muted }}>
          {title}
        </div>
      )}
      <div className="flex items-end justify-center gap-7">
        <div className="flex items-end gap-1.5">
          <div className="text-[64px] font-bold leading-none tabular-nums">{String(weeks).padStart(2, "0")}</div>
          <div className="pb-1.5 text-[13px] leading-none" style={{ color: muted }}>
            weeks
          </div>
        </div>
        <div className="flex items-end gap-1.5">
          <div className="text-[64px] font-bold leading-none tabular-nums">{String(days).padStart(2, "0")}</div>
          <div className="pb-1.5 text-[13px] leading-none" style={{ color: muted }}>
            days
          </div>
        </div>
      </div>
      <div className="mt-[18px] flex gap-1">
        {Array.from({ length: nWeeks }, (_, i) => {
          const len = Math.min(7, totalDays - i * 7);
          const w = Math.min(Math.max((elapsedDays - i * 7) / len, 0), 1) * 100;
          return (
            <div key={i} className="h-3 flex-1 overflow-hidden rounded-full" style={{ background: track }}>
              <div className="h-full transition-[width] duration-500" style={{ width: `${w}%`, background: color }} />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[13px] tabular-nums" style={{ color: muted }}>
        <span>{fmt(START)}</span>
        <span>{Math.round(pct)}%</span>
        <span>{fmt(END - DAY)}</span>
      </div>
    </div>
  );
}
