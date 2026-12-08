"use client";

import { useEffect, useMemo, useState } from "react";
import { useData } from "./data";
import { normalizeFeedUrl, parseICS } from "./ics";
import type { ClassEntry, ClassKind, Course, TagColor, TimetableFeed } from "./types";

/** One class on the timetable, from a class you typed in or from a calendar link. */
export interface TimetableEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  location: string;
  description?: string;
  color: TagColor;
  course: Course | null;
  kind?: ClassKind;
  /** Set for classes you typed in (so they can be edited). */
  classId?: string;
  /** Set for events from a calendar link. */
  feedId?: string;
  allDay?: boolean;
}

export const CLASS_KINDS: { id: ClassKind; label: string }[] = [
  { id: "lecture", label: "Lecture" },
  { id: "lab", label: "Lab" },
  { id: "exercise", label: "Exercise session" },
  { id: "other", label: "Other" },
];

export function mondayOf(d: Date) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
export function addDaysDate(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function hhmm(d: Date) {
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** Finds the course a calendar event is about, by name. */
export function matchCourse(title: string, courses: Course[]): Course | null {
  const t = title.toLowerCase();
  let best: Course | null = null;
  for (const c of courses) {
    const n = c.name.toLowerCase().trim();
    if (n.length >= 3 && t.includes(n) && (!best || n.length > best.name.length)) best = c;
  }
  return best;
}

// ---------------------------------------------------------------------
// Calendar links: fetched through /api/ics, kept for 15 minutes in memory
// and as a copy in this browser so the timetable also shows offline.
// ---------------------------------------------------------------------

const memo = new Map<string, { at: number; text: string }>();
const FRESH_MS = 15 * 60000;
const LS_PREFIX = "ics-cache:";

async function fetchFeed(url: string, force = false): Promise<string> {
  const hit = memo.get(url);
  if (hit && !force && Date.now() - hit.at < FRESH_MS) return hit.text;
  try {
    const res = await fetch(`/api/ics?url=${encodeURIComponent(normalizeFeedUrl(url))}`);
    const text = await res.text();
    if (!res.ok) throw new Error(text || `Error ${res.status}`);
    memo.set(url, { at: Date.now(), text });
    try {
      if (text.length < 1_500_000) localStorage.setItem(LS_PREFIX + url, text);
    } catch {}
    return text;
  } catch (e) {
    const cached = localStorage.getItem(LS_PREFIX + url);
    if (cached) return cached;
    throw e;
  }
}

/** Checks a link before saving it. Returns how many events it has in the coming months. */
export async function testFeed(url: string) {
  const text = await fetchFeed(url, true);
  const now = new Date();
  return parseICS(text, addDaysDate(now, -30), addDaysDate(now, 180)).length;
}

export function forgetFeed(url: string) {
  memo.delete(url);
  try {
    localStorage.removeItem(LS_PREFIX + url);
  } catch {}
}

/** Raw text of every visible calendar link, refreshed every 15 minutes. */
function useFeedTexts(feeds: TimetableFeed[]) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(0);
  const key = feeds.map((f) => f.url).join("|");
  useEffect(() => {
    let alive = true;
    for (const url of key ? key.split("|") : []) {
      fetchFeed(url)
        .then((t) => {
          if (!alive) return;
          setTexts((s) => (s[url] === t ? s : { ...s, [url]: t }));
          setErrors((s) => (s[url] ? { ...s, [url]: "" } : s));
        })
        .catch((e) => alive && setErrors((s) => ({ ...s, [url]: e instanceof Error ? e.message : String(e) })));
    }
    const t = setInterval(() => setTick((n) => n + 1), FRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [key, tick]);
  return { texts, errors };
}

function expandClass(c: ClassEntry, from: Date, to: Date, courses: Course[]): TimetableEvent[] {
  const out: TimetableEvent[] = [];
  const course = c.course_id ? (courses.find((x) => x.id === c.course_id) ?? null) : null;
  const [sh, sm] = c.start.split(":").map(Number);
  const [eh, em] = c.end.split(":").map(Number);
  for (let d = mondayOf(from); d < to; d = addDaysDate(d, 7)) {
    const day = addDaysDate(d, c.weekday - 1);
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em);
    if (start < to && end > from) {
      out.push({
        id: `${c.id}@${start.getTime()}`,
        title: c.title || course?.name || "Class",
        start,
        end,
        location: c.location ?? "",
        color: c.color ?? course?.color ?? "blue",
        course,
        kind: c.kind,
        classId: c.id,
      });
    }
  }
  return out;
}

/** Every class between `from` and `to`: typed-in ones and those from calendar links. */
export function useTimetable(from: Date, to: Date) {
  const { profile, courses } = useData();
  const classes = profile?.timetable;
  const feeds = useMemo(() => (profile?.timetable_feeds ?? []).filter((f) => !f.hidden), [profile?.timetable_feeds]);
  const { texts, errors } = useFeedTexts(feeds);
  const fromMs = from.getTime();
  const toMs = to.getTime();

  const events = useMemo(() => {
    const f = new Date(fromMs);
    const t = new Date(toMs);
    const list: TimetableEvent[] = (classes ?? []).flatMap((c) => expandClass(c, f, t, courses));
    for (const feed of feeds) {
      const text = texts[feed.url];
      if (!text) continue;
      for (const e of parseICS(text, f, t)) {
        const course = matchCourse(e.title, courses);
        list.push({
          id: `${feed.id}:${e.uid}`,
          title: e.title,
          start: e.start,
          end: e.end,
          location: e.location,
          description: e.description,
          color: course?.color ?? feed.color ?? "blue",
          course,
          feedId: feed.id,
          allDay: e.allDay,
        });
      }
    }
    return list.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [classes, feeds, texts, courses, fromMs, toMs]);

  const loading = feeds.some((f) => !texts[f.url] && !errors[f.url]);
  return { events, errors, loading, feeds };
}
