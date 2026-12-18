"use client";

import { tagBg, tagFg } from "@/lib/constants";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { addDaysDate, hhmm, useTimetable } from "@/lib/timetable";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { Icon } from "../Icon";
import { t } from "@/lib/i18n";

/** Today's classes from the timetable, with the one that's on now highlighted. */
export function ClassesWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["classes"];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { events, loading } = useTimetable(today, addDaysDate(today, 2));
  const tomorrow = addDaysDate(today, 1);
  const on = (d: Date) => events.filter((e) => !e.allDay && e.start.toDateString() === d.toDateString());
  // Once today's last class is over, the widget looks ahead to tomorrow by itself.
  const doneToday = !loading && on(today).every((e) => e.end <= now) && on(tomorrow).length > 0;
  const days = cfg.showTomorrow ? [today, tomorrow] : doneToday ? [tomorrow] : [today];
  const ahead = !cfg.showTomorrow && doneToday;

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || t("Today's classes")}</h3>
        <Link href="/timetable" className="text-xs text-muted hover:text-text">
          {t("Timetable")}
        </Link>
      </div>
      {days.map((d, di) => {
        const list = on(d);
        const isTomorrow = d.getTime() === tomorrow.getTime();
        return (
          <div key={d.getTime()} className={di ? "mt-3 border-t border-line pt-2" : ""}>
            {cfg.showTomorrow && (
              <div className="mb-1 text-xs font-medium text-muted">{di ? t("Tomorrow") : t("Today")}</div>
            )}
            {ahead && (
              <div className="mb-1 text-xs font-medium text-muted">
                {t("{v}tomorrow", { v: on(today).length ? t("Done for today · ") : t("No classes today · ") })}
              </div>
            )}
            {list.length === 0 ? (
              <p className="py-1 text-sm text-muted">{loading ? t("Loading…") : t("No classes.")}</p>
            ) : (
              <ul className="space-y-1">
                {list.map((e) => {
                  const live = e.start <= now && e.end > now;
                  const past = e.end <= now;
                  const mins = Math.round((e.start.getTime() - now.getTime()) / 60000);
                  return (
                    <li
                      key={e.id}
                      className={`flex gap-2 rounded-md py-1 pr-1 pl-2 text-sm ${past ? "opacity-50" : ""}`}
                      style={{
                        borderLeft: `3px solid ${tagFg(e.color)}`,
                        background: live ? tagBg(e.color) : undefined,
                      }}
                    >
                      <span className="w-11 shrink-0 text-xs leading-5 text-muted tabular-nums">{hhmm(e.start)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 truncate font-medium">
                          {e.course && <Icon value={e.course.icon} size={12} />}
                          <span className="truncate">{e.title}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted">
                          <span>{t("until {hhmm}", { hhmm: hhmm(e.end) })}</span>
                          {e.location && (
                            <span className="flex min-w-0 items-center gap-0.5 truncate">
                              <MapPin size={10} className="shrink-0" /> {e.location}
                            </span>
                          )}
                        </div>
                      </div>
                      {live && <span className="self-center text-[10px] font-semibold uppercase">{t("Now")}</span>}
                      {!live && mins > 0 && mins <= 60 && !isTomorrow && (
                        <span className="self-center text-[10px] text-muted">{t("in {mins} min", { mins: mins })}</span>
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
