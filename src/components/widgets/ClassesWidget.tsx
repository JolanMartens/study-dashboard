"use client";

import { tagBg, tagFg } from "@/lib/constants";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { addDaysDate, hhmm, useTimetable } from "@/lib/timetable";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { Icon } from "../Icon";

/** Today's classes from the timetable, with the one that's on now highlighted. */
export function ClassesWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["classes"];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { events, loading } = useTimetable(today, addDaysDate(today, cfg.showTomorrow ? 2 : 1));
  const days = cfg.showTomorrow ? [today, addDaysDate(today, 1)] : [today];

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Today's classes"}</h3>
        <Link href="/timetable" className="text-xs text-muted hover:text-text">
          Timetable
        </Link>
      </div>
      {days.map((d, di) => {
        const list = events.filter((e) => !e.allDay && e.start.toDateString() === d.toDateString());
        return (
          <div key={d.getTime()} className={di ? "mt-3 border-t border-line pt-2" : ""}>
            {cfg.showTomorrow && <div className="mb-1 text-xs font-medium text-muted">{di ? "Tomorrow" : "Today"}</div>}
            {list.length === 0 ? (
              <p className="py-1 text-sm text-muted">{loading ? "Loading…" : "No classes."}</p>
            ) : (
              <ul className="space-y-1">
                {list.map((e) => {
                  const on = e.start <= now && e.end > now;
                  const past = e.end <= now;
                  const mins = Math.round((e.start.getTime() - now.getTime()) / 60000);
                  return (
                    <li
                      key={e.id}
                      className={`flex gap-2 rounded-md py-1 pr-1 pl-2 text-sm ${past ? "opacity-50" : ""}`}
                      style={{
                        borderLeft: `3px solid ${tagFg(e.color)}`,
                        background: on ? tagBg(e.color) : undefined,
                      }}
                    >
                      <span className="w-11 shrink-0 text-xs leading-5 text-muted tabular-nums">{hhmm(e.start)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 truncate font-medium">
                          {e.course && <Icon value={e.course.icon} size={12} />}
                          <span className="truncate">{e.title}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted">
                          <span>until {hhmm(e.end)}</span>
                          {e.location && (
                            <span className="flex min-w-0 items-center gap-0.5 truncate">
                              <MapPin size={10} className="shrink-0" /> {e.location}
                            </span>
                          )}
                        </div>
                      </div>
                      {on && <span className="self-center text-[10px] font-semibold uppercase">Now</span>}
                      {!on && mins > 0 && mins <= 60 && di === 0 && (
                        <span className="self-center text-[10px] text-muted">in {mins} min</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
