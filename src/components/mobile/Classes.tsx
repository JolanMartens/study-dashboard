"use client";

/** Plan > Classes on phones: the classes of one day under a week to pick from. */
import { useMemo, useState } from "react";
import { CalendarSync, Plus, RefreshCw } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { tagFg } from "@/lib/constants";
import { addDaysDate, hhmm, useTimetable, type TimetableEvent } from "@/lib/timetable";
import { mondayOf } from "../planner/PlanGrid";
import { HeaderButton, useNow } from "./kit";
import { ClassRow } from "./DayItems";
import { PlanHeader } from "./Planner";
import { WeekStrip } from "./WeekStrip";
import { dateLocale, t } from "@/lib/i18n";

/** "45 min" or "1 h 30" of nothing between two classes. */
const gapText = (ms: number) => {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const time = !h ? `${min} min` : min % 60 ? `${h} h ${min % 60}` : `${h} h`;
  return t("{time} free", { time });
};

export function MobileClasses({
  onOpen,
  onAdd,
  onFeeds,
}: {
  onOpen: (e: TimetableEvent) => void;
  onAdd: () => void;
  onFeeds: () => void;
}) {
  const { profile } = useData();
  const [date, setDate] = useState(todayISO);
  const now = useNow();
  const monday = mondayOf(date);
  const from = useMemo(() => parseISO(monday), [monday]);
  // One week further than the strip, to say when the next class is.
  const to = useMemo(() => addDaysDate(from, 14), [from]);
  const { events, errors, loading, feeds } = useTimetable(from, to);
  const day = parseISO(date);
  const end = addDaysDate(day, 1);
  const list = events.filter((e) => e.start < end && e.end > day);
  const next = events.find((e) => !e.allDay && e.start >= end);
  const empty = events.length === 0 && !loading && (profile?.timetable?.length ?? 0) + feeds.length === 0;

  return (
    <div>
      <PlanHeader page="/timetable">
        {loading && <RefreshCw size={14} className="animate-spin text-muted" aria-label={t("Loading calendars")} />}
        <HeaderButton label={t("Calendar links")} onClick={onFeeds}>
          <CalendarSync size={17} />
        </HeaderButton>
        <HeaderButton label={t("Add class")} onClick={onAdd}>
          <Plus size={19} />
        </HeaderButton>
      </PlanHeader>
      <WeekStrip
        date={date}
        onChange={setDate}
        dots={(d) => {
          const a = parseISO(d);
          const b = addDaysDate(a, 1);
          return events.filter((e) => e.start < b && e.end > a).map((e) => tagFg(e.color));
        }}
      />
      {feeds
        .filter((f) => errors[f.url])
        .map((f) => (
          <p
            key={f.id}
            className="mb-3 rounded-2xl px-4 py-3 text-sm"
            style={{ background: "var(--st-todo-bg)", color: "var(--st-todo-fg)" }}
          >
            {t("Couldn't load")} <b>{f.name}</b>: {errors[f.url]}
          </p>
        ))}
      {list.length > 0 ? (
        <div className="flex flex-col gap-2">
          {list.map((e, i) => {
            const before = list[i - 1];
            const gap = before && !before.allDay ? e.start.getTime() - before.end.getTime() : 0;
            return (
              <div key={e.id}>
                {gap >= 30 * 60000 && <div className="mb-2 pl-14 text-xs text-muted">{gapText(gap)}</div>}
                <ClassRow event={e} now={now} onOpen={() => onOpen(e)} />
              </div>
            );
          })}
        </div>
      ) : empty ? (
        <div className="card px-6 py-8 text-center">
          <p className="app-title text-lg font-semibold">{t("Your week at a glance")}</p>
          <p className="mt-1 mb-5 text-sm text-muted">
            {t("Paste a calendar link from TimeEdit, Google Calendar or Outlook, or add your classes by hand.")}
          </p>
          <button className="btn btn-primary w-full justify-center" onClick={onFeeds}>
            <CalendarSync size={15} /> {t("Add a calendar link")}
          </button>
          <button className="btn mt-2 w-full justify-center" onClick={onAdd}>
            <Plus size={15} /> {t("Add class")}
          </button>
        </div>
      ) : (
        <div className="card px-6 py-8 text-center">
          <p className="app-title text-lg font-semibold">{t("No classes")}</p>
          {next && (
            <p className="mt-1 text-sm text-muted">
              {t("Next: {title}, {day} {time}", {
                title: next.title,
                day: next.start.toLocaleDateString(dateLocale(), { weekday: "long" }),
                time: hhmm(next.start),
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
