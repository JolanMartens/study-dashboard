"use client";

/** Seven days in a row to pick from. Swipe it (or use the arrows) for another week. */
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import { WEEK, mondayOf } from "../planner/PlanGrid";
import { dateLocale, t } from "@/lib/i18n";

export function WeekStrip({
  date,
  onChange,
  dots,
}: {
  date: string;
  onChange: (date: string) => void;
  /** Colors of the dots under a day: what's on it. */
  dots: (date: string) => string[];
}) {
  const monday = mondayOf(date);
  const today = todayISO();
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const step = (dir: number) => onChange(addDays(date, 7 * dir));
  const d0 = new Date(date + "T12:00");
  return (
    <div className="mb-4">
      <div className="mb-1 flex items-center gap-1 pl-1">
        <span className="app-title flex-1 text-lg font-semibold first-letter:uppercase">
          {date === today
            ? t("Today")
            : d0.toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long" })}
        </span>
        {date !== today && (
          <button
            className="press rounded-full px-2.5 py-1 text-sm font-semibold text-accent"
            onClick={() => onChange(today)}
          >
            {t("Today")}
          </button>
        )}
        <button className="icon-btn" onClick={() => step(-1)} aria-label={t("Previous week")}>
          <ChevronLeft size={19} />
        </button>
        <button className="icon-btn" onClick={() => step(1)} aria-label={t("Next week")}>
          <ChevronRight size={19} />
        </button>
      </div>
      <div
        className="grid touch-pan-y grid-cols-7 gap-1 select-none"
        onPointerDown={(e) => {
          swipe.current = { x: e.clientX, y: e.clientY };
          moved.current = false;
        }}
        onPointerMove={(e) => {
          const s = swipe.current;
          if (!s || Math.abs(e.clientX - s.x) < 45 || Math.abs(e.clientY - s.y) > 40) return;
          swipe.current = null;
          moved.current = true;
          step(e.clientX < s.x ? 1 : -1);
        }}
        onPointerUp={() => (swipe.current = null)}
        onPointerCancel={() => (swipe.current = null)}
      >
        {WEEK.map((name, i) => {
          const d = addDays(monday, i);
          const on = d === date;
          return (
            <button
              key={i}
              // The end of a swipe isn't a tap on a day.
              onClick={() => !moved.current && onChange(d)}
              aria-pressed={on}
              aria-label={new Date(d + "T12:00").toLocaleDateString(dateLocale(), {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              className={`press flex flex-col items-center rounded-2xl pt-2 pb-1.5 ${
                on ? "bg-accent text-accent-fg" : d === today ? "bg-surface text-accent" : ""
              }`}
            >
              <span className={`text-[11px] font-medium ${on ? "opacity-85" : "text-muted"}`}>{name}</span>
              <span className="app-title text-lg leading-tight font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className="mt-1 flex h-1.5 gap-0.5">
                {dots(d)
                  .slice(0, 3)
                  .map((c, k) => (
                    <span
                      key={k}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: on ? "currentColor" : c }}
                    />
                  ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
