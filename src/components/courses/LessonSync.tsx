"use client";

import { useEffect, useMemo, useRef } from "react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { tracksLessons, toMMDD } from "@/lib/lessons";
import { addDaysDate, useTimetable } from "@/lib/timetable";
import { t } from "@/lib/i18n";

/**
 * Turns classes on your timetable into lessons (only with "Fill in lessons from my timetable" on).
 * Each course remembers up to which day it was filled, so lessons you delete don't come back.
 */
export function LessonSync() {
  const { profile } = useData();
  if (!profile?.lessons_from_timetable) return null;
  return <Sync />;
}

function Sync() {
  const { courses, lessons, profile, terms, coursesForTerm, insert, update } = useData();
  const today = todayISO();
  // From about a semester back to two weeks ahead.
  const [from, to] = useMemo(() => {
    const now = new Date(today + "T00:00");
    return [addDaysDate(now, -150), addDaysDate(now, 15)];
  }, [today]);
  const { events, loading, errors } = useTimetable(from, to);
  // Don't move on while a calendar link can't be read, or its lessons would be skipped for good.
  const failed = Object.values(errors).some(Boolean);
  const until = todayISO(addDaysDate(to, -1));
  const busy = useRef(false);

  useEffect(() => {
    if (loading || failed || busy.current) return;
    const tracked = courses.filter((c) => tracksLessons(c, profile) && (c.lessons_synced_until ?? "") < until);
    if (!tracked.length) return;
    busy.current = true;
    // The first time, start at the beginning of the course's semester (or 1 September), not in last year's summer.
    const [y, m] = today.split("-").map(Number);
    const schoolStart = `${m >= 8 ? y : y - 1}-09-01`;
    const startOf = (courseId: string) => {
      const starts = terms
        .filter((t) => t.start_date && t.start_date <= today && coursesForTerm(t).some((c) => c.id === courseId))
        .map((t) => t.start_date!)
        .sort();
      const s = starts.find((d) => d >= schoolStart) ?? schoolStart;
      return todayISO(addDaysDate(new Date(s + "T00:00"), -1));
    };
    for (const c of tracked) {
      const after = c.lessons_synced_until ?? startOf(c.id);
      const have = lessons.filter((l) => l.course_id === c.id);
      const haveDates = new Set(have.map((l) => l.date).filter(Boolean));
      const days = [
        ...new Set(
          events
            .filter((e) => e.course?.id === c.id && !e.allDay)
            .map((e) => todayISO(e.start))
            .filter((d) => d > after && d <= until),
        ),
      ].sort();
      let n = have.length;
      let sort = have.reduce((m, l) => Math.max(m, l.sort), 0);
      for (const d of days) {
        if (haveDates.has(toMMDD(d))) continue;
        n++;
        insert("lessons", {
          course_id: c.id,
          title: t("Lesson {n}", { n: n }),
          date: toMMDD(d),
          status: "todo",
          auto: true,
          sort: ++sort,
        });
      }
      update("courses", c.id, { lessons_synced_until: until });
    }
    busy.current = false;
  }, [loading, failed, events, courses, lessons, profile, terms, coursesForTerm, today, until, insert, update]);

  return null;
}
