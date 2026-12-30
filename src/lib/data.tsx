"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  getBackend,
  type AppUser,
  type PublicProfile,
  type RoomStatus,
  type LiveTime,
  type Row,
  type TableName,
  type WriteOp,
} from "./backend";

import { splitMinutes, type DayTime } from "./dayTime";
import { MAX_BREAK_MS, MIN_BREAK_MS } from "./dayRecap";
import { minutesOn, streak, studyTasks, weekMinutes } from "./stats";
import { buildWidgetFeed, newWidgetId } from "./widgetFeed";
import { NEXT_CHAPTER_STATUS } from "./constants";
import { suggestCourseLook } from "./courseIcon";
import { recolorIcon } from "./icons";
import type { ParsedCourse } from "./importText";
import { applyDensity, applyFont, applyIconWeight, applyTheme } from "./themes";
import { todayISO, uid } from "./dates";
import type {
  Chapter,
  Context,
  Course,
  Profile,
  Repeat,
  Session,
  StoredImage,
  Exam,
  PlanBlock,
  ChapterStatus,
  Task,
  Term,
  Widget,
  WidgetConfigs,
  WidgetType,
  Year,
  Lesson,
  LessonStatus,
  SessionLink,
} from "./types";
import { isSharing, isSharingExams } from "./types";
import { NEXT_LESSON_STATUS, tracksLessons } from "./lessons";
import { parseISO } from "./dates";
import { SAVE_DELAY_MS, SAVE_MAX_WAIT_MS, mergeOp, minimalSorts, opId, opKey } from "./saveQueue";
import { showToast } from "./toast";
import { keepBeating, markBeat } from "./beat";
import { onSharedChange, readShared, writeShared } from "./tabStore";
import { onWindowNews, tellWindows, type WindowNews } from "./windowSync";
import { t } from "@/lib/i18n";

/** The shared clock for "I'm online" (see beat.ts). */
const ONLINE_BEAT = "beat-online";
/** What you're studying, shared by all windows and kept through a refresh. */
const STUDYING_STORE = "studying-now";
type Studying = NonNullable<PublicProfile["studying"]>;
function readStudying(uid: string): Studying | null {
  const v = readShared<{ uid: string; studying: Studying | null } | null>(STUDYING_STORE, null);
  return v?.uid === uid && v.studying && Date.parse(v.studying.until) > Date.now() ? v.studying : null;
}

type Rows = {
  contexts: Context;
  years: Year;
  terms: Term;
  courses: Course;
  chapters: Chapter;
  tasks: Task;
  widgets: Widget;
  sessions: Session;
  images: StoredImage;
  exams: Exam;
  blocks: PlanBlock;
  lessons: Lesson;
};
type State = { [K in TableName]: Rows[K][] };

const EMPTY: State = {
  contexts: [],
  years: [],
  terms: [],
  courses: [],
  chapters: [],
  tasks: [],
  widgets: [],
  sessions: [],
  images: [],
  exams: [],
  blocks: [],
  lessons: [],
};
const DEFAULT_PROFILE: Profile = {
  theme: "light",
  active_term_id: null,
  course_columns: 2,
};

const bySort = <T extends { sort: number }>(a: T, b: T) => a.sort - b.sort;

export function nextSort(list: { sort: number }[]) {
  return list.length ? Math.max(...list.map((r) => r.sort)) + 1 : 1;
}

/** Where unsaved study time comes from: your own timers, a study room, or a session waiting for your review. */
const LIVE_SOURCES = ["pomodoro", "stopwatch", "room", "review"] as const;
type LiveSource = (typeof LIVE_SOURCES)[number];

interface DataApi extends State {
  user: AppUser | null;
  /** false until we know whether someone is signed in */
  authReady: boolean;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  activeTerm: Term | null;
  setActiveTerm: (id: string) => void;
  setProfile: (patch: Partial<Profile>) => void;
  coursesForTerm: (term: Term | null) => Course[];
  insert: <K extends TableName>(table: K, row: Partial<Rows[K]>) => Rows[K];
  update: <K extends TableName>(table: K, id: string, patch: Partial<Rows[K]>) => void;
  /** Deletes a row (and what hangs off it). Shows "… deleted · Undo" unless `silent`. */
  remove: <K extends TableName>(table: K, id: string, opts?: { silent?: boolean }) => void;
  /** Puts back what the last delete removed (also Ctrl+Z while its message shows). */
  undoRemove: () => boolean;
  /** Where your changes are: all saved, waiting to be bundled, on their way, or a save failed. */
  saveStatus: SaveStatus;
  /** Today's date (YYYY-MM-DD). Changes at midnight, so pages left open move on to the new day. */
  today: string;
  reorder: <K extends TableName>(table: K, orderedIds: string[]) => void;
  addYear: (name: string) => void;
  setTermCourses: (termId: string, courseIds: string[]) => void;
  addWidget: <T extends WidgetType>(type: T, config?: WidgetConfigs[T], extra?: Partial<Widget>) => void;
  signOut: () => Promise<void>;
  /** Changes a task's status; finishing a recurring task creates the next one. */
  setTaskStatus: (task: Task, status: Task["status"]) => void;
  /**
   * Saves study time, on the days it was studied: one session per day when it ran past midnight. `efficiency` is
   * your own 0-100 rating, if you gave one.
   */
  addSession: (
    minutes: number,
    courseId: string | null,
    efficiency?: number | null,
    link?: SessionLink | null,
    when?: { days?: DayTime[]; endedAt: number },
  ) => void;
  /** Remembers a break you took, for the recaps. It's kept with your latest session. */
  addBreak: (from: number, to: number) => void;
  /** Tells friends you're studying (focus timer running), or null when you stop. */
  /** since: when you started (counting earlier stretches of a paused timer); default now. */
  setStudying: (info: { courseId: string | null; until: Date; since?: Date } | null) => void;
  /**
   * Tells friends which study room you're in (and what its timer is doing), or null when you're in none. Undefined: not
   * known (yet).
   */
  setRoomStatus: (status: RoomStatus | null | undefined) => void;
  /** Study time that isn't saved yet, per timer: it counts on the leaderboard right away. */
  live: LiveTime[];
  setLive: (from: LiveSource, time: LiveTime | null) => void;
  shareCourse: (courseId: string) => Promise<string>;
  importSharedCourse: (
    code: string,
    yearId: string,
    period: Course["period"],
  ) => Promise<{ name: string; chapters: number; lessons: number }>;
  /** Adds courses from a pasted list. A course that already exists in that year only gets the chapters it's missing. */
  importCourses: (
    list: ParsedCourse[],
    yearId: string,
    period: Course["period"],
  ) => { added: string[]; skipped: string[] };
  addFriend: (code: string) => Promise<PublicProfile | null>;
  removeFriend: (uid: string) => void;
  exportData: () => Record<string, unknown>;
  /** Ticks a plan block on or off. Ticking moves its chapter one status forward; un-ticking puts it back. */
  toggleBlockDone: (block: PlanBlock) => ChapterStatus | null;
  /** Shares your exam days (not the plan) under a code. */
  shareExams: () => Promise<string>;
  /** Adds exams from a code; returns how many were added. */
  importSharedExams: (code: string) => Promise<number>;
  /** Makes a new private widget link, or turns it off. Any earlier link stops working. */
  setWidgetLink: (on: boolean) => Promise<void>;
  deleteAccount: (password?: string) => Promise<void>;
}

/** The next due date for a recurring task. */
export function nextDueDate(from: string, repeat: Repeat) {
  const d = parseISO(from);
  if (repeat === "daily") d.setDate(d.getDate() + 1);
  if (repeat === "weekly") d.setDate(d.getDate() + 7);
  if (repeat === "monthly") {
    const day = d.getDate();
    d.setMonth(d.getMonth() + 1, 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  if (repeat === "weekdays") {
    do d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6);
  }
  return todayISO(d);
}

export type SaveStatus = "saved" | "pending" | "saving" | "error";

/** What "Undo" says for each kind of row, in the singular and plural. */
const REMOVED_LABEL: Partial<Record<TableName, [string, string]>> = {
  tasks: [t("Task deleted"), t("tasks deleted")],
  chapters: [t("Chapter deleted"), t("chapters deleted")],
  lessons: [t("Lesson deleted"), t("lessons deleted")],
  blocks: [t("Removed from the plan"), t("blocks removed from the plan")],
  widgets: [t("Widget removed"), t("widgets removed")],
  exams: [t("Exam deleted"), t("exams deleted")],
  contexts: [t("Context deleted"), t("contexts deleted")],
  courses: [t("Course deleted"), t("courses deleted")],
  years: [t("Year deleted"), t("years deleted")],
  terms: [t("Period deleted"), t("periods deleted")],
  sessions: [t("Study time removed"), t("study times removed")],
};

const DataContext = createContext<DataApi | null>(null);

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}

/** The rows after these changes. Made for changes from another window, so it never adds a row twice. */
function applyOps(s: State, ops: WriteOp[]): State {
  const next = { ...s } as unknown as Record<TableName, Row[]>;
  for (const op of ops) {
    const rows = next[op.table];
    if (op.kind === "delete") next[op.table] = rows.filter((r) => r.id !== op.id);
    else if (op.kind === "update") next[op.table] = rows.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
    else if (rows.some((r) => r.id === op.row.id)) next[op.table] = rows.map((r) => (r.id === op.row.id ? op.row : r));
    else next[op.table] = [...rows, op.row];
  }
  return next as unknown as State;
}

function applyLook(patch: Partial<Profile>) {
  if (patch.theme) applyTheme(patch.theme);
  if (patch.font) applyFont(patch.font);
  if (patch.icon_weight) applyIconWeight(patch.icon_weight);
  if (patch.density) applyDensity(patch.density);
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** First sign-in: a school year with two semesters, two starter contexts and the default widgets. */
function starterData(): { profile: Profile; ops: WriteOp[] } {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const yearId = uid();
  const s1 = uid();
  const s2 = uid();
  const set = (table: TableName, row: Record<string, unknown>): WriteOp => ({
    kind: "set",
    table,
    row: { id: uid(), ...row } as Row,
  });
  const ops: WriteOp[] = [
    set("years", {
      id: yearId,
      name: `${startYear}–${startYear + 1}`,
      sort: 1,
    }),
    set("terms", {
      id: s1,
      year_id: yearId,
      name: t("Semester 1"),
      kind: "s1",
      start_date: null,
      end_date: null,
      sort: 1,
    }),
    set("terms", {
      id: s2,
      year_id: yearId,
      name: t("Semester 2"),
      kind: "s2",
      start_date: null,
      end_date: null,
      sort: 2,
    }),
    set("contexts", {
      name: t("Personal"),
      type: "personal",
      icon: "🏠",
      color: "orange",
      sort: 1,
    }),
    set("contexts", {
      name: t("Chores"),
      type: "personal",
      icon: "🧹",
      color: "brown",
      sort: 2,
    }),
    set("widgets", { type: "countdown", config: { useTerm: true }, sort: 1 }),
    set("widgets", { type: "links", config: { items: [] }, sort: 2 }),
    set("widgets", {
      type: "progress",
      config: { title: t("Progress") },
      sort: 3,
    }),
  ];
  const month = now.getMonth();
  const profile = {
    ...DEFAULT_PROFILE,
    // New accounts agreed to the privacy policy when signing up.
    privacy_accepted_at: new Date().toISOString(),
    onboarding_pending: true,
    // Everything is new to them: no popup about one new button.
    history_seen: true,
    recap_seen: true,
    active_term_id: month >= 1 && month <= 6 ? s2 : s1,
  };
  return { profile, ops };
}

// ---------- Changes kept while a tab closes ----------
const unsavedKey = (uid: string) => `study-dashboard-unsaved-${uid}`;

function stashUnsaved(uid: string, ops: WriteOp[], profile: Partial<Profile> | null) {
  try {
    const prev = JSON.parse(localStorage.getItem(unsavedKey(uid)) ?? "null") as {
      ops: WriteOp[];
      profile: Partial<Profile> | null;
    } | null;
    localStorage.setItem(
      unsavedKey(uid),
      JSON.stringify({
        ops: [...(prev?.ops ?? []), ...ops],
        profile: prev?.profile || profile ? { ...prev?.profile, ...profile } : null,
      }),
    );
  } catch {
    /* storage full or blocked */
  }
}

function clearUnsaved(uid: string) {
  try {
    localStorage.removeItem(unsavedKey(uid));
  } catch {
    /* ignore */
  }
}

async function replayUnsaved(uid: string) {
  let saved: { ops: WriteOp[]; profile: Partial<Profile> | null } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(unsavedKey(uid)) ?? "null");
  } catch {
    /* ignore */
  }
  if (!saved) return;
  const backend = getBackend();
  // Fold them like the live queue does, then send them one by one so a single stale edit can't block the rest.
  const merged = new Map<string, WriteOp>();
  for (const op of saved.ops ?? [])
    merged.set(opKey(op.table, opId(op)), mergeOp(merged.get(opKey(op.table, opId(op))), op));
  await Promise.all([
    saved.profile ? backend.saveProfile(uid, saved.profile).catch(() => {}) : null,
    backend
      .write(uid, [...merged.values()])
      .catch(() => Promise.all([...merged.values()].map((op) => backend.write(uid, [op]).catch(() => {})))),
  ]);
  clearUnsaved(uid);
}

const CHAPTER_RANK: Record<ChapterStatus, number> = { todo: 0, active: 1, ready: 2, mastered: 3 };
const LESSON_RANK: Record<LessonStatus, number> = { todo: 0, ongoing: 1, done: 2, reviewed: 3 };

/**
 * The status a chapter moves to when its block is ticked off: the one picked when planning (it never moves a
 * chapter back), or else one step further. null: nothing changes.
 */
function chapterGoal(from: ChapterStatus, goal: PlanBlock["goal"]): ChapterStatus | null {
  if (goal && goal in CHAPTER_RANK) {
    const g = goal as ChapterStatus;
    return CHAPTER_RANK[g] > CHAPTER_RANK[from] ? g : null;
  }
  return from === "mastered" ? null : NEXT_CHAPTER_STATUS[from];
}
function lessonGoal(from: LessonStatus, goal: PlanBlock["goal"]): LessonStatus | null {
  if (goal && goal in LESSON_RANK) {
    const g = goal as LessonStatus;
    return LESSON_RANK[g] > LESSON_RANK[from] ? g : null;
  }
  return from === "reviewed" ? null : NEXT_LESSON_STATUS[from];
}

/** A short fingerprint of a text (to tell if something changed without keeping all of it). */
function hashText(text: string) {
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 33) ^ c;
  }
  return `${text.length}:${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}
const readLocal = (key: string) => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};
const writeLocal = (key: string, value: string) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* private mode */
  }
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [studying, setStudyingState] = useState<PublicProfile["studying"]>(null);

  // ---------- Changes made in other windows of this browser ----------
  /** Whose data is on the screen (null while it's still loading). */
  const loadedUid = useRef<string | null>(null);
  /** What other windows changed while this one was still loading. */
  const early = useRef<WindowNews[]>([]);
  const applyNews = useCallback((news: WindowNews) => {
    if (loadedUid.current === null) return void early.current.push(news);
    if (news.uid !== loadedUid.current) return;
    if (news.ops?.length) {
      stateRef.current = applyOps(stateRef.current, news.ops);
      setState((s) => applyOps(s, news.ops!));
    }
    if (news.profile) {
      const patch = news.profile;
      setProfileState((p) => ({ ...(p ?? DEFAULT_PROFILE), ...patch }));
      applyLook(patch);
    }
  }, []);
  useEffect(() => onWindowNews(applyNews), [applyNews]);

  // A new day: re-render everything that shows "today" (due labels, today's plan, goal rings...).
  // Starts empty: the date is only read in the browser (the page itself is prerendered without a clock).
  const [today, setToday] = useState("");
  useEffect(() => {
    const check = () => setToday(todayISO());
    if (!today) check();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    const t = setTimeout(check, midnight.getTime() - now.getTime());
    // Timers sleep with the laptop lid closed, so also check when you come back.
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [today]);

  // ---------- Auth + initial load ----------
  useEffect(() => {
    const backend = getBackend();
    return backend.onAuth(async (u) => {
      setUser(u);
      setAuthReady(true);
      loadedUid.current = null;
      if (!u) {
        early.current = [];
        setState(EMPTY);
        setProfileState(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        // Changes from last time that didn't get out before the tab closed.
        await replayUnsaved(u.uid);
        let { profile: prof, tables } = await backend.loadAll(u.uid);
        if (!prof) {
          const starter = starterData();
          await backend.write(u.uid, starter.ops);
          await backend.saveProfile(u.uid, starter.profile);
          ({ profile: prof, tables } = await backend.loadAll(u.uid));
        }
        stateRef.current = tables as unknown as State;
        setState(tables as unknown as State);
        setStudyingState(readStudying(u.uid));
        const p = { ...DEFAULT_PROFILE, ...prof };
        setProfileState(p);
        applyTheme(p.theme);
        applyFont(p.font ?? "default");
        applyIconWeight(p.icon_weight ?? "regular");
        applyDensity(p.density ?? "comfortable");
        loadedUid.current = u.uid;
        early.current.splice(0).forEach(applyNews);
      } catch (e) {
        const msg = errMsg(e);
        setError(
          /permission/i.test(msg)
            ? t(
                "Could not load your data: {msg} The Firestore rules in the Firebase console are probably out of date. Paste firestore.rules from the repo and click Publish.",
                { msg: msg },
              )
            : t("Could not load your data: {msg}", { msg: msg }),
        );
      }
      setLoading(false);
    });
  }, [applyNews]);

  // ---------- Writes: update the screen first, save in bundles; undo on failure ----------
  // Changes wait a moment (SAVE_DELAY_MS after the last one) and go out together, with several edits to
  // the same row folded into one write. Hiding or closing the tab saves right away.
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const pending = useRef(0);
  const queue = useRef(new Map<string, { op: WriteOp; orig: Row | null }>());
  const profileQueue = useRef<Partial<Profile> | null>(null);
  const timers = useRef<{ idle: ReturnType<typeof setTimeout> | null; max: ReturnType<typeof setTimeout> | null }>({
    idle: null,
    max: null,
  });

  const clearTimers = () => {
    if (timers.current.idle) clearTimeout(timers.current.idle);
    if (timers.current.max) clearTimeout(timers.current.max);
    timers.current = { idle: null, max: null };
  };

  /** Drops everything that hasn't been saved yet (signing out, deleting the account). */
  const discardQueue = useCallback(() => {
    clearTimers();
    queue.current.clear();
    profileQueue.current = null;
  }, []);

  /**
   * Saves everything that is waiting, now. When the tab is closing, the changes are also kept in
   * localStorage first: if the page is gone before the save gets out, the next visit sends them.
   */
  const flush = useCallback((leaving = false) => {
    clearTimers();
    const u = userRef.current;
    const entries = [...queue.current.values()];
    const prof = profileQueue.current;
    queue.current.clear();
    profileQueue.current = null;
    if (!u || (!entries.length && !prof)) {
      if (pending.current === 0) setSaveStatus((st) => (st === "pending" ? "saved" : st));
      return;
    }
    const backend = getBackend();
    let failedAny = false;
    setSaveStatus("saving");
    const ops = entries.map((e) => e.op);
    if (leaving) stashUnsaved(u.uid, ops, prof);
    const jobs: Promise<unknown>[] = [];
    if (prof) {
      pending.current++;
      jobs.push(
        backend
          .saveProfile(u.uid, prof)
          .catch((e) => {
            failedAny = true;
            setError(t("Could not save settings: {errMsg}", { errMsg: errMsg(e) }));
          })
          .finally(() => pending.current--),
      );
    }
    if (entries.length) {
      pending.current++;
      jobs.push(
        backend
          .write(u.uid, ops)
          .catch(async () => {
            // One bad row (say, an edit to something another tab deleted) shouldn't undo everything else:
            // try each change on its own and only put back the ones that really fail.
            const failed: { op: WriteOp; orig: Row | null }[] = [];
            let msg = "";
            for (const e of entries) {
              try {
                await backend.write(u.uid, [e.op]);
              } catch (err) {
                failed.push(e);
                msg ||= errMsg(err);
              }
            }
            if (!failed.length) return;
            failedAny = true;
            setError(t("Could not save: {msg}", { msg: msg }));
            const next = { ...stateRef.current } as unknown as Record<TableName, Row[]>;
            for (const { op, orig } of failed) {
              const id = opId(op);
              const rest = next[op.table].filter((r) => r.id !== id);
              next[op.table] = orig ? [...rest, orig] : rest;
            }
            stateRef.current = next as unknown as State;
            setState(next as unknown as State);
            tellWindows({
              uid: u.uid,
              ops: failed.map(({ op, orig }) =>
                orig ? { kind: "set", table: op.table, row: orig } : { kind: "delete", table: op.table, id: opId(op) },
              ),
            });
          })
          .finally(() => pending.current--),
      );
    }
    Promise.all(jobs).then(() => {
      if (leaving) clearUnsaved(u.uid);
      // Only "saved" once nothing else is waiting or on its way.
      if (failedAny) setSaveStatus("error");
      else if (pending.current === 0 && queue.current.size === 0 && !profileQueue.current) setSaveStatus("saved");
    });
  }, []);

  const schedule = useCallback(() => {
    setSaveStatus("pending");
    if (timers.current.idle) clearTimeout(timers.current.idle);
    timers.current.idle = setTimeout(() => flush(), SAVE_DELAY_MS);
    timers.current.max ??= setTimeout(() => flush(), SAVE_MAX_WAIT_MS);
  }, [flush]);

  // Save right away when the tab is hidden or closed; warn while changes are still on their way.
  useEffect(() => {
    const unsaved = () => queue.current.size > 0 || !!profileQueue.current;
    const onLeave = (e: BeforeUnloadEvent) => {
      if (unsaved()) flush(true);
      if (pending.current > 0) e.preventDefault();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && unsaved()) flush(true);
    };
    const onPageHide = () => unsaved() && flush(true);
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush]);

  const commit = useCallback(
    (ops: WriteOp[], before: State) => {
      if (!user || !ops.length) return;
      tellWindows({ uid: user.uid, ops });
      const b = before as unknown as Record<TableName, Row[]>;
      for (const op of ops) {
        const key = opKey(op.table, opId(op));
        const prev = queue.current.get(key);
        queue.current.set(key, {
          op: mergeOp(prev?.op, op),
          orig: prev ? prev.orig : (b[op.table].find((r) => r.id === opId(op)) ?? null),
        });
      }
      schedule();
    },
    [user, schedule],
  );

  const queueProfile = useCallback(
    (patch: Partial<Profile>) => {
      profileQueue.current = { ...profileQueue.current, ...patch };
      schedule();
    },
    [schedule],
  );

  const insert = useCallback(
    <K extends TableName>(table: K, row: Partial<Rows[K]>) => {
      const before = stateRef.current;
      const full = { id: uid(), ...row } as Rows[K] & {
        sort?: number;
        created_at?: string;
      };
      if (full.sort === undefined) full.sort = nextSort(before[table]);
      if (table === "tasks") full.created_at ??= new Date().toISOString();
      // Keep the ref current so several inserts in a row see each other.
      stateRef.current = {
        ...stateRef.current,
        [table]: [...stateRef.current[table], full],
      };
      setState((s) => ({ ...s, [table]: [...s[table], full] }));
      commit([{ kind: "set", table, row: full as unknown as Row }], before);
      return full as Rows[K];
    },
    [commit],
  );

  const update = useCallback(
    <K extends TableName>(table: K, id: string, patch: Partial<Rows[K]>) => {
      const before = stateRef.current;
      const apply = (s: State) =>
        ({
          ...s,
          [table]: (s[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)),
        }) as State;
      // Right away too, so a reorder() straight after this (a widget dragged to another area) builds on it.
      stateRef.current = apply(stateRef.current);
      setState(apply);
      commit(
        [
          {
            kind: "update",
            table,
            id,
            patch: patch as Record<string, unknown>,
          },
        ],
        before,
      );
    },
    [commit],
  );

  /** Deletes a row and everything that hangs off it (Firestore has no cascades). */
  /** What the last delete(s) removed or changed, so "Undo" can put it back. Deletes in one go share one Undo. */
  const undoGroup = useRef<{
    rows: Map<string, { table: TableName; row: Row }>;
    count: number;
    table: TableName;
  } | null>(null);
  const lastUndo = useRef<(() => void) | null>(null);

  const restoreRows = useCallback(
    (rows: { table: TableName; row: Row }[]) => {
      const before = stateRef.current;
      const next = { ...before } as unknown as Record<TableName, Row[]>;
      for (const { table, row } of rows) {
        const rest = next[table].filter((r) => r.id !== row.id);
        next[table] = [...rest, row];
      }
      stateRef.current = next as unknown as State;
      setState(next as unknown as State);
      // A full write of each row: also brings back rows whose delete already reached the database.
      commit(
        rows.map(({ table, row }) => ({ kind: "set", table, row })),
        before,
      );
    },
    [commit],
  );

  const remove = useCallback(
    <K extends TableName>(table: K, id: string, opts?: { silent?: boolean }) => {
      const s = stateRef.current;
      const ops: WriteOp[] = [];
      const del = (t: TableName, ids: string[]) => ids.forEach((i) => ops.push({ kind: "delete", table: t, id: i }));

      let courseIds: string[] = [];
      let termIds: string[] = [];
      if (table === "years") {
        courseIds = s.courses.filter((c) => c.year_id === id).map((c) => c.id);
        termIds = s.terms.filter((t) => t.year_id === id).map((t) => t.id);
        del("terms", termIds);
        del("courses", courseIds);
      }
      if (table === "courses") courseIds = [id];
      if (table === "chapters") {
        del(
          "blocks",
          s.blocks.filter((b) => b.chapter_id === id).map((b) => b.id),
        );
        // Unlink it from lessons.
        s.lessons
          .filter((l) => l.chapter_ids?.includes(id))
          .forEach((l) =>
            ops.push({
              kind: "update",
              table: "lessons",
              id: l.id,
              patch: { chapter_ids: l.chapter_ids!.filter((c) => c !== id) },
            }),
          );
      }
      if (table === "lessons")
        del(
          "blocks",
          s.blocks.filter((b) => b.lesson_id === id).map((b) => b.id),
        );
      if (courseIds.length) {
        const cs = new Set(courseIds);
        del(
          "exams",
          s.exams.filter((e) => e.course_id && cs.has(e.course_id)).map((e) => e.id),
        );
        del(
          "blocks",
          s.blocks.filter((b) => b.course_id && cs.has(b.course_id)).map((b) => b.id),
        );
        const chs = new Set(s.chapters.filter((c) => cs.has(c.course_id)).map((c) => c.id));
        del(
          "blocks",
          s.blocks
            .filter((b) => b.chapter_id && chs.has(b.chapter_id) && !(b.course_id && cs.has(b.course_id)))
            .map((b) => b.id),
        );
        del(
          "chapters",
          s.chapters.filter((c) => cs.has(c.course_id)).map((c) => c.id),
        );
        del(
          "lessons",
          s.lessons.filter((l) => cs.has(l.course_id)).map((l) => l.id),
        );
        s.tasks
          .filter((t) => t.course_id && cs.has(t.course_id))
          .forEach((t) =>
            ops.push({
              kind: "update",
              table: "tasks",
              id: t.id,
              patch: { course_id: null },
            }),
          );
        s.terms
          .filter((t) => !termIds.includes(t.id) && t.course_ids?.some((c) => cs.has(c)))
          .forEach((t) =>
            ops.push({
              kind: "update",
              table: "terms",
              id: t.id,
              patch: { course_ids: t.course_ids!.filter((c) => !cs.has(c)) },
            }),
          );
      }
      if (table === "contexts") {
        s.tasks
          .filter((t) => t.context_id === id)
          .forEach((t) =>
            ops.push({
              kind: "update",
              table: "tasks",
              id: t.id,
              patch: { context_id: null },
            }),
          );
      }
      ops.push({ kind: "delete", table, id });

      // Apply the same changes to the screen.
      const next = { ...s } as unknown as Record<TableName, Row[]>;
      for (const op of ops) {
        if (op.kind === "delete") next[op.table] = next[op.table].filter((r) => r.id !== op.id);
        if (op.kind === "update")
          next[op.table] = next[op.table].map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
      }
      // Keep the ref current too, so several removes in a row (or a remove then an insert) see each other.
      stateRef.current = next as unknown as State;
      setState(next as unknown as State);
      commit(ops, s);

      // Remember how it was, for Undo. Several deletes in the same moment (clear plan) get one message.
      const label = REMOVED_LABEL[table];
      if (opts?.silent || !label) return;
      const b = s as unknown as Record<TableName, Row[]>;
      let group = undoGroup.current;
      if (!group) {
        group = { rows: new Map(), count: 0, table };
        undoGroup.current = group;
        setTimeout(() => {
          const g = undoGroup.current;
          undoGroup.current = null;
          if (!g) return;
          const rows = [...g.rows.values()];
          const run = () => {
            lastUndo.current = null;
            restoreRows(rows);
          };
          lastUndo.current = run;
          const [one, many] = REMOVED_LABEL[g.table]!;
          showToast(g.count === 1 ? one : `${g.count} ${many}`, { action: { label: t("Undo"), run } });
        }, 0);
      }
      group.count++;
      for (const op of ops) {
        const key = opKey(op.table, opId(op));
        if (group.rows.has(key)) continue;
        const orig = b[op.table].find((r) => r.id === opId(op));
        if (orig) group.rows.set(key, { table: op.table, row: orig });
      }
    },
    [commit, restoreRows],
  );

  const undoRemove = useCallback(() => {
    const run = lastUndo.current;
    if (!run) return false;
    run();
    return true;
  }, []);

  const reorder = useCallback(
    <K extends TableName>(table: K, orderedIds: string[]) => {
      const before = stateRef.current;
      const rows = before[table] as { id: string; sort: number }[];
      // Only the rows that really move get a new sort value (usually just one).
      const current = new Map(rows.filter((r) => orderedIds.includes(r.id)).map((r) => [r.id, r.sort]));
      const changed = minimalSorts(
        current,
        orderedIds.filter((id) => current.has(id)),
      );
      const ops: WriteOp[] = [...changed].map(([id, sort]) => ({ kind: "update", table, id, patch: { sort } }));
      const next = {
        ...before,
        [table]: rows.map((r) => (changed.has(r.id) ? { ...r, sort: changed.get(r.id)! } : r)),
      } as State;
      stateRef.current = next;
      setState(next);
      commit(ops, before);
    },
    [commit],
  );

  // Keep what your widget link shows up to date (a few seconds after changes), while the link is on.
  const widgetLink = profile?.widget_link ?? null;
  const lastFeed = useRef("");
  /** A link that is being turned off, so a waiting save doesn't bring it back. */
  const closingLink = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !widgetLink || loading) return;
    const tk = setTimeout(() => {
      if (closingLink.current === widgetLink) return;
      const feed = buildWidgetFeed(stateRef.current);
      const key = widgetLink + JSON.stringify(feed);
      if (key === lastFeed.current) return;
      lastFeed.current = key;
      getBackend()
        .saveWidgetFeed(user.uid, widgetLink, feed)
        .catch(() => {
          lastFeed.current = "";
        });
    }, 3000);
    return () => clearTimeout(tk);
  }, [user, widgetLink, loading, today, state.sessions, state.courses, state.tasks, state.contexts, state.blocks]);

  // ---------- Profile ----------
  const setProfile = useCallback(
    (patch: Partial<Profile>) => {
      setProfileState((p) => ({ ...(p ?? DEFAULT_PROFILE), ...patch }));
      applyLook(patch);
      if (user) tellWindows({ uid: user.uid, profile: patch });
      if (user && patch.share_profile === false) {
        writeLocal(`pub-profile:${user.uid}`, "");
        writeLocal(`pub-activity:${user.uid}`, "");
        getBackend()
          .savePublicProfile(user.uid, null)
          .catch(() => {});
      }
      if (user) queueProfile(patch);
    },
    [user, queueProfile],
  );

  const setWidgetLink = useCallback(
    async (on: boolean) => {
      if (!user) return;
      const old = profileRef.current?.widget_link;
      const id = on ? newWidgetId() : null;
      // Save first: if that fails (no connection, or the database rules aren't published), nothing changes.
      if (id) await getBackend().saveWidgetFeed(user.uid, id, buildWidgetFeed(stateRef.current));
      if (old) {
        closingLink.current = old;
        try {
          await getBackend().saveWidgetFeed(user.uid, old, null);
        } catch (e) {
          closingLink.current = null;
          throw e;
        }
      }
      setProfile({ widget_link: id });
    },
    [user, setProfile],
  );

  const setActiveTerm = useCallback((id: string) => setProfile({ active_term_id: id }), [setProfile]);

  const addYear = useCallback(
    (name: string) => {
      const year = insert("years", {
        name,
        sort: nextSort(stateRef.current.years),
      });
      insert("terms", {
        year_id: year.id,
        name: t("Semester 1"),
        kind: "s1",
        start_date: null,
        end_date: null,
        sort: 1,
      });
      insert("terms", {
        year_id: year.id,
        name: t("Semester 2"),
        kind: "s2",
        start_date: null,
        end_date: null,
        sort: 2,
      });
    },
    [insert],
  );

  const setTermCourses = useCallback(
    (termId: string, courseIds: string[]) => update("terms", termId, { course_ids: courseIds }),
    [update],
  );

  const addWidget = useCallback(
    <T extends WidgetType>(type: T, config?: WidgetConfigs[T], extra?: Partial<Widget>) => {
      insert("widgets", { type, config: config ?? {}, ...extra } as Partial<Widget>);
    },
    [insert],
  );

  const signOut = useCallback(async () => {
    flush();
    await getBackend().signOut();
  }, [flush]);

  const setTaskStatus = useCallback(
    (task: Task, status: Task["status"]) => {
      update("tasks", task.id, {
        status,
        completed_at: status === "done" ? new Date().toISOString() : null,
      });
      if (status === "done" && task.status !== "done" && task.repeat && task.repeat !== "none") {
        // Next date after the current due date, skipping any dates that are already in the past.
        const today = todayISO();
        let next = nextDueDate(task.due_date ?? today, task.repeat);
        while (next <= today) next = nextDueDate(next, task.repeat);
        insert("tasks", {
          title: task.title,
          status: "todo",
          context_id: task.context_id,
          course_id: task.course_id,
          priority: task.priority,
          repeat: task.repeat,
          due_date: next,
          completed_at: null,
        });
      }
    },
    [update, insert],
  );

  const addSession = useCallback(
    (
      minutes: number,
      courseId: string | null,
      efficiency?: number | null,
      link?: SessionLink | null,
      when?: { days?: DayTime[]; endedAt: number },
    ) => {
      splitMinutes(minutes, when?.days, when?.endedAt ?? Date.now()).forEach((part, i) =>
        insert("sessions", {
          course_id: courseId,
          ...(link?.chapterId && { chapter_id: link.chapterId }),
          ...(link?.lessonId && { lesson_id: link.lessonId }),
          minutes: part.minutes,
          date: part.date,
          ended_at: new Date(part.end).toISOString(),
          ...(i > 0 && { continued: true }),
          ...(part.runs && { runs: part.runs }),
          ...(efficiency != null && { efficiency: Math.round(Math.max(0, Math.min(100, efficiency))) }),
        }),
      );
    },
    [insert],
  );

  const addBreak = useCallback(
    (from: number, to: number) => {
      if (to - from < MIN_BREAK_MS || to - from > MAX_BREAK_MS) return;
      let last: Session | undefined;
      for (const s of stateRef.current.sessions) if (!s.added && (!last || s.ended_at > last.ended_at)) last = s;
      if (last) update("sessions", last.id, { breaks: [...(last.breaks ?? []), Math.round(from), Math.round(to)] });
    },
    [update],
  );

  // ---------- Sharing courses ----------
  const shareCourse = useCallback(
    async (courseId: string) => {
      const s = stateRef.current;
      const course = s.courses.find((c) => c.id === courseId);
      if (!course || !user) throw new Error(t("Course not found"));
      // One code per course. It's a copy made when you first shared, not a live link: your later changes
      // (and your progress) never show up at your friends'.
      if (course.share_code) return course.share_code;
      const chapterRows = s.chapters.filter((c) => c.course_id === courseId).sort(bySort);
      const chapters = chapterRows.map((c) => c.title);
      const index = new Map(chapterRows.map((c, i) => [c.id, i]));
      // Lessons go along with their date and the chapters they cover, not your ticks.
      const lessons = s.lessons
        .filter((l) => l.course_id === courseId)
        .sort(bySort)
        .slice(0, 300)
        .map((l) => ({
          title: l.title,
          date: l.date ?? null,
          chapters: (l.chapter_ids ?? []).map((id) => index.get(id)).filter((i): i is number => i != null),
        }));
      const code = await getBackend().shareCourse({
        owner: user.uid,
        ownerName: profileRef.current?.display_name || user.name || user.email || t("A friend"),
        name: course.name,
        icon: course.icon,
        color: course.color,
        chapters,
        ...(lessons.length ? { lessons } : {}),
        created_at: new Date().toISOString(),
      });
      setProfile({ shared_codes: [...(profileRef.current?.shared_codes ?? []), code] });
      update("courses", courseId, { share_code: code });
      return code;
    },
    [user, setProfile, update],
  );

  const toggleBlockDone = useCallback(
    (block: PlanBlock): ChapterStatus | null => {
      const task = block.task_id ? stateRef.current.tasks.find((t) => t.id === block.task_id) : undefined;
      if (task) {
        update("blocks", block.id, { done: !block.done });
        setTaskStatus(task, block.done ? "todo" : "done");
        return null;
      }
      const ch = block.chapter_id ? stateRef.current.chapters.find((c) => c.id === block.chapter_id) : undefined;
      const ls = block.lesson_id ? stateRef.current.lessons.find((l) => l.id === block.lesson_id) : undefined;
      if (ls) {
        // Lessons move To do → Done → Reviewed, or to the status you picked when planning (block.goal).
        // Returns a chapter-like status for the confetti.
        if (!block.done) {
          const next = lessonGoal(ls.status, block.goal);
          if (!next) {
            update("blocks", block.id, { done: true, prev_status: null });
            return null;
          }
          update("blocks", block.id, { done: true, prev_status: ls.status });
          update("lessons", ls.id, { status: next, status_at: new Date().toISOString() });
          return next === "reviewed" ? "mastered" : next === "done" ? "ready" : null;
        }
        update("blocks", block.id, { done: false, prev_status: null });
        const prev = block.prev_status as LessonStatus | null | undefined;
        if (prev && prev in NEXT_LESSON_STATUS && ls.status === lessonGoal(prev, block.goal))
          update("lessons", ls.id, { status: prev });
        return null;
      }
      if (!block.done) {
        const next = ch ? chapterGoal(ch.status, block.goal) : null;
        if (ch && next) {
          update("blocks", block.id, { done: true, prev_status: ch.status });
          update("chapters", ch.id, { status: next, status_at: new Date().toISOString() });
          return next;
        }
        update("blocks", block.id, { done: true, prev_status: null });
        return null;
      }
      update("blocks", block.id, { done: false, prev_status: null });
      const prev = block.prev_status as ChapterStatus | null | undefined;
      if (ch && prev && ch.status === chapterGoal(prev, block.goal)) update("chapters", ch.id, { status: prev });
      return null;
    },
    [update, setTaskStatus],
  );

  const shareExams = useCallback(async () => {
    if (!user) throw new Error(t("Not signed in"));
    const s = stateRef.current;
    const today = todayISO();
    const exams = s.exams
      .filter((e) => e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        course: e.title || s.courses.find((c) => c.id === e.course_id)?.name || t("Exam"),
        date: e.date,
        time: e.time,
        location: e.location,
      }));
    if (!exams.length) throw new Error(t("You have no upcoming exams to share."));
    const code = await getBackend().shareCourse({
      kind: "exams",
      owner: user.uid,
      ownerName: profileRef.current?.display_name || user.name || user.email || t("A friend"),
      name: t("Exam schedule"),
      icon: "",
      color: "red",
      chapters: [],
      exams,
      created_at: new Date().toISOString(),
    });
    setProfile({ shared_codes: [...(profileRef.current?.shared_codes ?? []), code] });
    return code;
  }, [user, setProfile]);

  const importSharedExams = useCallback(
    async (code: string) => {
      const shared = await getBackend().getSharedCourse(code);
      if (!shared || shared.kind !== "exams" || !shared.exams)
        throw new Error(t("No exam schedule found with that code."));
      let added = 0;
      for (const e of shared.exams) {
        const s = stateRef.current;
        const course = s.courses.find((c) => c.name.trim().toLowerCase() === e.course.trim().toLowerCase());
        const dupe = s.exams.some(
          (x) => x.date === e.date && (course ? x.course_id === course.id : x.title === e.course),
        );
        if (dupe) continue;
        insert("exams", {
          course_id: course?.id ?? null,
          title: course ? undefined : e.course,
          date: e.date,
          time: e.time,
          location: e.location,
        });
        added++;
      }
      return added;
    },
    [insert],
  );

  /** Everything stored for this account, as one JSON file (GDPR: right of access / portability). */
  const exportData = useCallback(() => {
    const s = stateRef.current;
    return {
      exported_at: new Date().toISOString(),
      account: { uid: user?.uid, email: user?.email, name: user?.name },
      profile: profileRef.current,
      ...s,
    };
  }, [user]);

  const deleteAccount = useCallback(
    async (password?: string) => {
      if (!user) return;
      // Nothing waiting to be saved should bring rows back after they're deleted.
      discardQueue();
      // Leave your study room first (and close it if you made it).
      const room = profileRef.current?.room_code;
      if (room) {
        const b = getBackend();
        await b.setRoomMember(room, user.uid, null).catch(() => {});
        await b.deleteRoom(room).catch(() => {}); // only works if you are the owner
      }
      const link = profileRef.current?.widget_link;
      closingLink.current = link ?? null;
      if (link)
        await getBackend()
          .saveWidgetFeed(user.uid, link, null)
          .catch(() => {});
      await getBackend().deleteAccount(user.uid, {
        password,
        sharedCodes: profileRef.current?.shared_codes ?? [],
      });
      setState(EMPTY);
      setProfileState(null);
    },
    [user, discardQueue],
  );

  const importSharedCourse = useCallback(
    async (code: string, yearId: string, period: Course["period"]) => {
      const shared = await getBackend().getSharedCourse(code);
      if (!shared) throw new Error(t("No course found with that code."));
      const course = insert("courses", {
        year_id: yearId,
        name: shared.name,
        icon: shared.icon,
        color: shared.color as Course["color"],
        period,
        note: "",
        sort: nextSort(stateRef.current.courses),
      });
      const chapterIds = shared.chapters.map(
        (title, i) =>
          insert("chapters", {
            course_id: course.id,
            title,
            status: "todo",
            sort: i + 1,
          }).id,
      );
      const lessons = shared.lessons ?? [];
      lessons.forEach((l, i) =>
        insert("lessons", {
          course_id: course.id,
          title: l.title,
          date: l.date ?? null,
          status: "todo",
          chapter_ids: (l.chapters ?? []).map((n) => chapterIds[n]).filter(Boolean),
          sort: i + 1,
        }),
      );
      // A course shared with lessons shows them, even if you track lessons nowhere else.
      if (lessons.length && !profileRef.current?.lessons_default) update("courses", course.id, { track_lessons: true });
      return { name: shared.name, chapters: chapterIds.length, lessons: lessons.length };
    },
    [insert, update],
  );

  const importCourses = useCallback(
    (list: ParsedCourse[], yearId: string, period: Course["period"]) => {
      const added: string[] = [];
      const skipped: string[] = [];
      const usedColors: string[] = stateRef.current.courses.filter((x) => x.year_id === yearId).map((x) => x.color);
      for (const c of list) {
        const existing = stateRef.current.courses.find(
          (x) => x.year_id === yearId && x.name.trim().toLowerCase() === c.name.trim().toLowerCase(),
        );
        if (existing) {
          // Same course already there: only add the chapters it doesn't have yet.
          const have = stateRef.current.chapters.filter((ch) => ch.course_id === existing.id);
          const titles = new Set(have.map((ch) => ch.title.trim().toLowerCase()));
          let sort = nextSort(have);
          const missing = c.chapters.filter((ch) => !titles.has(ch.title.trim().toLowerCase()));
          missing.forEach((ch) =>
            insert("chapters", { course_id: existing.id, title: ch.title, status: ch.status, sort: sort++ }),
          );
          skipped.push(
            missing.length ? t("{name} (+{length} chapters)", { name: c.name, length: missing.length }) : c.name,
          );
          continue;
        }
        // An icon or color left out of the text: one that fits the name, and a color the year doesn't use much yet.
        let { icon, color } = c;
        if (c.auto?.icon || c.auto?.color) {
          const look = suggestCourseLook(c.name, usedColors);
          if (c.auto.color) color = look.color;
          icon = c.auto.icon ? recolorIcon(look.icon, color) : recolorIcon(icon, color);
        }
        const course = insert("courses", {
          year_id: yearId,
          name: c.name,
          icon,
          color,
          period,
          note: "",
          sort: nextSort(stateRef.current.courses),
        });
        usedColors.push(color);
        c.chapters.forEach((ch, i) =>
          insert("chapters", { course_id: course.id, title: ch.title, status: ch.status, sort: i + 1 }),
        );
        added.push(c.name);
      }
      return { added, skipped };
    },
    [insert],
  );

  // ---------- Social ----------
  const setStudying = useCallback((info: { courseId: string | null; until: Date; since?: Date } | null) => {
    const course = info && stateRef.current.courses.find((c) => c.id === info.courseId);
    const next = info && {
      course: course?.name ?? null,
      since: (info.since ?? new Date()).toISOString(),
      until: info.until.toISOString(),
    };
    if (userRef.current) writeShared(STUDYING_STORE, { uid: userRef.current.uid, studying: next });
    setStudyingState(next);
  }, []);
  // Started or stopped in another window: tell friends the same thing from here.
  useEffect(
    () =>
      onSharedChange([STUDYING_STORE], () => {
        if (userRef.current) setStudyingState(readStudying(userRef.current.uid));
      }),
    [],
  );

  const [roomStatus, setRoomStatusState] = useState<RoomStatus | null | undefined>(undefined);
  const setRoomStatus = useCallback((status: RoomStatus | null | undefined) => {
    // Only a real change re-renders (the room ticks every second).
    setRoomStatusState((prev) => (JSON.stringify(prev) === JSON.stringify(status) ? prev : status));
  }, []);

  const [liveBy, setLiveBy] = useState<Partial<Record<LiveSource, LiveTime>>>({});
  const setLive = useCallback((from: LiveSource, time: LiveTime | null) => {
    const next = time && (time.since || time.ms > 0) ? time : undefined;
    setLiveBy((prev) => (JSON.stringify(prev[from]) === JSON.stringify(next) ? prev : { ...prev, [from]: next }));
  }, []);
  // Always in the same order, so every window tells friends exactly the same.
  const live = useMemo(() => LIVE_SOURCES.map((from) => liveBy[from]).filter((x): x is LiveTime => !!x), [liveBy]);

  // "Online": while the app is open, refresh `seen` on your public profile now and then.
  const pingUid = user && isSharing(profile) ? user.uid : null;
  useEffect(() => {
    if (!pingUid) return;
    return keepBeating(ONLINE_BEAT, pingUid, () =>
      getBackend()
        .touchPublicProfile(pingUid, Date.now())
        .catch(() => {}),
    );
  }, [pingUid]);

  // Keep your public profile up to date while sharing is on (a few seconds after changes).
  const lastUrgent = useRef("");
  useEffect(() => {
    if (!user || !profile) return;
    const backend = getBackend();
    if (!isSharing(profile)) return;
    // A room invite goes out right away, and so does a break or pause in a room: a phone is often locked right after,
    // and then friends would see the time go on. Other changes are bundled for a few seconds.
    const urgentKey = JSON.stringify([
      profile.room_invite ?? null,
      profile.room_code ?? "",
      roomStatus && [roomStatus.phase, roomStatus.running, roomStatus.away],
    ]);
    const urgent = urgentKey !== lastUrgent.current;
    const tk = setTimeout(
      () => {
        lastUrgent.current = urgentKey;
        const s = stateRef.current;
        const today = todayISO();
        // Friends see the courses of the semester you're in now: the one whose dates hold today, else the one
        // you picked. Without semesters, all your courses.
        const terms = [...s.terms].sort(bySort);
        const shareTerm =
          terms.find(
            (x) => x.kind !== "custom" && x.start_date && x.end_date && x.start_date <= today && today <= x.end_date,
          ) ??
          terms.find((x) => x.start_date && x.end_date && x.start_date <= today && today <= x.end_date) ??
          terms.find((x) => x.id === profile.active_term_id) ??
          null;
        const allCourses = [...s.courses].sort(bySort);
        const shareCourses = !shareTerm
          ? allCourses
          : shareTerm.kind === "custom"
            ? allCourses.filter((c) => (shareTerm.course_ids ?? []).includes(c.id))
            : allCourses.filter(
                (c) => c.year_id === shareTerm.year_id && (c.period === shareTerm.kind || c.period === "year"),
              );
        const pub: PublicProfile = {
          uid: user.uid,
          name: profile.display_name || user.name || user.email?.split("@")[0] || t("Student"),
          photoURL: profile.photo || user.photoURL,
          studying,
          weekMinutes: weekMinutes(s.sessions),
          todayMinutes: minutesOn(s.sessions, today),
          live,
          streak: streak(s.sessions, studyTasks(s.tasks, s.contexts), 1, true, s.blocks).days,
          term: shareTerm?.name ?? null,
          courses: shareCourses.slice(0, 30).map((c) => {
            const ch = s.chapters.filter((x) => x.course_id === c.id);
            const ls = tracksLessons(c, profile) ? s.lessons.filter((x) => x.course_id === c.id) : [];
            return {
              name: c.name,
              icon: c.icon.startsWith("img:") ? "📘" : c.icon,
              total: ch.length,
              ready: ch.filter((x) => x.status === "ready").length,
              mastered: ch.filter((x) => x.status === "mastered").length,
              lessons: ls.length
                ? {
                    total: ls.length,
                    done: ls.filter((x) => x.status === "done").length,
                    reviewed: ls.filter((x) => x.status === "reviewed").length,
                  }
                : null,
            };
          }),
          exams: isSharingExams(profile)
            ? [...s.exams]
                .filter((e) => e.date >= today)
                .sort((a, b) => a.date.localeCompare(b.date))
                .slice(0, 40)
                .map((e) => {
                  const c = s.courses.find((x) => x.id === e.course_id);
                  return {
                    course: e.title || c?.name || t("Exam"),
                    icon: c ? (c.icon.startsWith("img:") ? "📘" : c.icon) : "",
                    date: e.date,
                    time: e.time,
                    location: e.location,
                  };
                })
            : [],
          room: profile.room_invite && profile.room_invite.code === profile.room_code ? profile.room_invite : null,
          inRoom: roomStatus ?? null,
          seen: Date.now(),
          updated_at: new Date().toISOString(),
        };
        // Only write when something friends can see actually changed (a theme switch changes nothing there).
        const { updated_at: _skip, seen: _seen, studying: timer, live: time, inRoom, room: invite, ...visible } = pub;
        void _skip;
        void _seen;
        const key = hashText(JSON.stringify(visible));
        // What you're doing right now is only sent by the device you do it on, when it changes there. Your laptop
        // doesn't know about the room or timer on your phone, so it must not tell friends that you're doing nothing.
        const doing = hashText(JSON.stringify([timer, time, inRoom, invite]));
        const idle = hashText(JSON.stringify([null, [], null, null]));
        // Remembered in this browser: opening the app doesn't write the same profile again, and of several windows
        // only the first one writes.
        const stored = `pub-profile:${user.uid}`;
        const storedDoing = `pub-activity:${user.uid}`;
        const lastDoing = readLocal(storedDoing);
        // In a room that isn't loaded yet, or that you left on another device.
        const roomUnknown = roomStatus === undefined && !!profile.room_code;
        const tellDoing = doing !== (lastDoing || idle) && !(roomUnknown && doing === idle);
        if (key === readLocal(stored) && !tellDoing) return;
        writeLocal(stored, key);
        if (tellDoing) writeLocal(storedDoing, doing);
        markBeat(ONLINE_BEAT, user.uid);
        const keep: (keyof PublicProfile)[] = !tellDoing
          ? ["studying", "live", "inRoom", "room"]
          : roomUnknown
            ? ["inRoom"]
            : [];
        backend.savePublicProfile(user.uid, pub, keep).catch(() => {
          writeLocal(stored, "");
          if (tellDoing) writeLocal(storedDoing, lastDoing ?? "");
        });
      },
      // A window in the background lets the one you're using go first.
      (urgent ? 150 : 3000) + (document.visibilityState === "hidden" ? 4000 : 0),
    );
    return () => clearTimeout(tk);
  }, [
    user,
    profile,
    studying,
    roomStatus,
    live,
    state.sessions,
    state.chapters,
    state.lessons,
    state.courses,
    state.exams,
    state.terms,
  ]);

  const addFriend = useCallback(
    async (code: string) => {
      const uid = code.trim();
      if (!uid || uid === user?.uid) return null;
      const [found] = await getBackend().getPublicProfiles([uid]);
      if (!found) return null;
      const friends = Array.from(new Set([...(profile?.friends ?? []), uid]));
      setProfile({ friends });
      // They get you as a friend too, without needing your code. (Needs the friend_requests rule.)
      if (user)
        getBackend()
          .sendFriendRequest(user.uid, uid)
          .catch(() => {});
      return found;
    },
    [user, profile, setProfile],
  );

  // Someone added you with your code: add them back, once per app start.
  const checkedRequests = useRef(false);
  useEffect(() => {
    if (!user || !profile || checkedRequests.current) return;
    checkedRequests.current = true;
    getBackend()
      .takeFriendRequests(user.uid)
      .then((from) => {
        const mine = profileRef.current?.friends ?? [];
        const fresh = from.filter((u) => u !== user.uid && !mine.includes(u));
        if (fresh.length) setProfile({ friends: [...mine, ...fresh] });
      })
      .catch(() => {
        // The rule isn't published yet, or offline: friends still work one way, like before.
      });
  }, [user, profile, setProfile]);

  const removeFriend = useCallback(
    (uid: string) =>
      setProfile({
        friends: (profile?.friends ?? []).filter((f) => f !== uid),
      }),
    [profile, setProfile],
  );

  // ---------- Derived ----------
  const sorted = useMemo(
    () => ({
      contexts: [...state.contexts].sort(bySort),
      years: [...state.years].sort(bySort),
      terms: [...state.terms].sort(bySort),
      courses: [...state.courses].sort(bySort),
      chapters: [...state.chapters].sort(bySort),
      tasks: state.tasks,
      widgets: [...state.widgets].sort(bySort),
      sessions: state.sessions,
      images: state.images,
      exams: [...state.exams].sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
      blocks: [...state.blocks].sort(bySort),
      lessons: [...state.lessons].sort(bySort),
    }),
    [state],
  );

  const activeTerm = useMemo(() => {
    const byId = sorted.terms.find((t) => t.id === profile?.active_term_id);
    if (byId) return byId;
    if (!sorted.terms.length) return null;
    // Fallback: a semester that contains today, otherwise the first one.
    const today = todayISO();
    return (
      sorted.terms.find((t) => t.start_date && t.end_date && t.start_date <= today && today <= t.end_date) ??
      sorted.terms[0]
    );
  }, [sorted.terms, profile?.active_term_id]);

  const coursesForTerm = useCallback(
    (term: Term | null) => {
      if (!term) return [];
      if (term.kind === "custom") {
        const ids = new Set(term.course_ids ?? []);
        return sorted.courses.filter((c) => ids.has(c.id));
      }
      return sorted.courses.filter(
        (c) => c.year_id === term.year_id && (c.period === term.kind || c.period === "year"),
      );
    },
    [sorted.courses],
  );

  // The name and picture you set in Settings win over the ones from your login.
  const shownUser = useMemo(
    () =>
      user && {
        ...user,
        name: profile?.display_name || user.name,
        photoURL: profile?.photo || user.photoURL,
      },
    [user, profile?.display_name, profile?.photo],
  );

  const api: DataApi = {
    ...sorted,
    user: shownUser,
    authReady,
    profile,
    loading,
    error,
    clearError: () => setError(null),
    activeTerm,
    setActiveTerm,
    setProfile,
    coursesForTerm,
    insert,
    update,
    remove,
    undoRemove,
    saveStatus,
    today,
    reorder,
    addYear,
    setTermCourses,
    addWidget,
    signOut,
    setTaskStatus,
    addSession,
    addBreak,
    setStudying,
    setRoomStatus,
    live,
    setLive,
    shareCourse,
    importSharedCourse,
    importCourses,
    exportData,
    toggleBlockDone,
    shareExams,
    importSharedExams,
    setWidgetLink,
    deleteAccount,
    addFriend,
    removeFriend,
  };

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>;
}
