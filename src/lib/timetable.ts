"use client";

import { useEffect, useMemo, useState } from "react";
import { useData } from "./data";
import { normalizeFeedUrl, parseICS } from "./ics";
import type { ClassEntry, ClassKind, Course, TagColor, TimetableFeed } from "./types";
import { dateLocale, t } from "@/lib/i18n";
import { getBackend } from "./backend";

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
  /** How the course was found: linked by you, or guessed from the title. */
  courseBy?: "link" | "auto" | null;
  kind?: ClassKind;
  /** Set for classes you typed in (so they can be edited). */
  classId?: string;
  /** Set for events from a calendar link. */
  feedId?: string;
  allDay?: boolean;
}

export const CLASS_KINDS: { id: ClassKind; label: string }[] = [
  { id: "lecture", label: t("Lecture") },
  { id: "lab", label: t("Lab") },
  { id: "exercise", label: t("Exercise session") },
  { id: "other", label: t("Other") },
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
  return d.toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });
}

/** The key a manual link is saved under: the event title without case, accents or extra spaces. */
export function linkKey(title: string) {
  return fold(title).replace(/\s+/g, " ").trim();
}

function fold(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// Small words that say nothing about which course it is (Dutch, English, French).
const STOP = new Set("en van de het der des in op voor met and of the for to a an et la le les du un une".split(" "));
function words(s: string) {
  return fold(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Edit distance between two words (Levenshtein). */
export function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 0 to 1: how close two words are. Typos, plurals and short forms like "transm" for "transmissie" score high. */
function wordScore(a: string, b: string) {
  if (a === b) return 1;
  // A shortened word (at least 4 letters) at the start counts almost fully.
  if (a.length >= 4 && b.startsWith(a)) return 0.9;
  if (b.length >= 4 && a.startsWith(b)) return 0.9;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/** 0 to 1: how much of the course name shows up in the event title. */
export function courseScore(title: string, courseName: string) {
  const name = fold(courseName).trim();
  if (name.length >= 3 && fold(title).includes(name)) return 1;
  const t = words(title);
  const c = words(courseName);
  if (!t.length || !c.length) return 0;
  let sum = 0;
  for (const w of c) {
    let best = 0;
    for (const x of t) best = Math.max(best, wordScore(w, x));
    // Words that are only a bit alike don't count.
    sum += best >= 0.75 ? best : 0;
  }
  return sum / c.length;
}

export type CourseLinks = Record<string, string | null>;

/**
 * Finds the course a calendar event is about.
 * 1. A link you made for this exact title (also "not a course").
 * 2. The course whose name, or a title you linked to it before, looks most like this title
 *    (forgiving typos and short forms).
 */
export function matchCourse(
  title: string,
  courses: Course[],
  links: CourseLinks = {},
): { course: Course | null; by: "link" | "auto" | null } {
  const key = linkKey(title);
  if (key in links) {
    const id = links[key];
    return { course: id ? (courses.find((c) => c.id === id) ?? null) : null, by: "link" };
  }
  let best: Course | null = null;
  let bestScore = 0;
  for (const c of courses) {
    let score = courseScore(title, c.name);
    // Titles you linked to this course before teach it what its other events look like.
    for (const [k, id] of Object.entries(links)) if (id === c.id) score = Math.max(score, courseScore(title, k) * 0.95);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return bestScore >= 0.7 ? { course: best, by: "auto" } : { course: null, by: null };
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
    // The route only works for signed-in people (so strangers can't use it as a free download service).
    const token = await getBackend().idToken().catch(() => null);
    const res = await fetch(`/api/ics?url=${encodeURIComponent(normalizeFeedUrl(url))}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || t("Error {status}", { status: res.status }));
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
        title: c.title || course?.name || t("Class"),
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
  const links = profile?.timetable_links;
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
        const { course, by } = matchCourse(e.title, courses, links);
        list.push({
          id: `${feed.id}:${e.uid}`,
          title: e.title,
          start: e.start,
          end: e.end,
          location: e.location,
          description: e.description,
          color: course?.color ?? feed.color ?? "blue",
          course,
          courseBy: by,
          feedId: feed.id,
          allDay: e.allDay,
        });
      }
    }
    return list.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [classes, feeds, texts, courses, links, fromMs, toMs]);

  const loading = feeds.some((f) => !texts[f.url] && !errors[f.url]);
  return { events, errors, loading, feeds };
}
