"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getBackend, type AppUser, type PublicProfile, type Row, type TableName, type WriteOp } from "./backend";
import { minutesOn, streak, studyTasks, weekMinutes } from "./stats";
import { NEXT_CHAPTER_STATUS } from "./constants";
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
} from "./types";
import { NEXT_LESSON_STATUS, tracksLessons } from "./lessons";
import { parseISO } from "./dates";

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
  remove: <K extends TableName>(table: K, id: string) => void;
  reorder: <K extends TableName>(table: K, orderedIds: string[]) => void;
  addYear: (name: string) => void;
  setTermCourses: (termId: string, courseIds: string[]) => void;
  addWidget: <T extends WidgetType>(type: T, config?: WidgetConfigs[T], extra?: Partial<Widget>) => void;
  signOut: () => Promise<void>;
  /** Changes a task's status; finishing a recurring task creates the next one. */
  setTaskStatus: (task: Task, status: Task["status"]) => void;
  /** Saves study time. `efficiency` is your own 0-100 rating, if you gave one. */
  addSession: (minutes: number, courseId: string | null, efficiency?: number | null) => void;
  /** Tells friends you're studying (focus timer running), or null when you stop. */
  setStudying: (info: { courseId: string | null; until: Date } | null) => void;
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

const DataContext = createContext<DataApi | null>(null);

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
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
      name: "Semester 1",
      kind: "s1",
      start_date: null,
      end_date: null,
      sort: 1,
    }),
    set("terms", {
      id: s2,
      year_id: yearId,
      name: "Semester 2",
      kind: "s2",
      start_date: null,
      end_date: null,
      sort: 2,
    }),
    set("contexts", {
      name: "Personal",
      type: "personal",
      icon: "🏠",
      color: "orange",
      sort: 1,
    }),
    set("contexts", {
      name: "Chores",
      type: "personal",
      icon: "🧹",
      color: "brown",
      sort: 2,
    }),
    set("widgets", { type: "countdown", config: { useTerm: true }, sort: 1 }),
    set("widgets", { type: "links", config: { items: [] }, sort: 2 }),
    set("widgets", {
      type: "progress",
      config: { title: "Progress" },
      sort: 3,
    }),
  ];
  const month = now.getMonth();
  const profile = {
    ...DEFAULT_PROFILE,
    // New accounts agreed to the privacy policy when signing up.
    privacy_accepted_at: new Date().toISOString(),
    onboarding_pending: true,
    active_term_id: month >= 1 && month <= 6 ? s2 : s1,
  };
  return { profile, ops };
}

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

  // ---------- Auth + initial load ----------
  useEffect(() => {
    const backend = getBackend();
    return backend.onAuth(async (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setState(EMPTY);
        setProfileState(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        let { profile: prof, tables } = await backend.loadAll(u.uid);
        if (!prof) {
          const starter = starterData();
          await backend.write(u.uid, starter.ops);
          await backend.saveProfile(u.uid, starter.profile);
          ({ profile: prof, tables } = await backend.loadAll(u.uid));
        }
        setState(tables as unknown as State);
        const p = { ...DEFAULT_PROFILE, ...prof };
        setProfileState(p);
        applyTheme(p.theme);
        applyFont(p.font ?? "default");
        applyIconWeight(p.icon_weight ?? "regular");
        applyDensity(p.density ?? "comfortable");
      } catch (e) {
        const msg = errMsg(e);
        setError(
          /permission/i.test(msg)
            ? `Could not load your data: ${msg} The Firestore rules in the Firebase console are probably out of date. Paste firestore.rules from the repo and click Publish.`
            : `Could not load your data: ${msg}`,
        );
      }
      setLoading(false);
    });
  }, []);

  // ---------- Writes: update the screen first, then save; undo on failure ----------
  // Warn before closing the tab while changes are still being saved.
  const pending = useRef(0);
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (pending.current > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const commit = useCallback(
    (ops: WriteOp[], before: State) => {
      if (!user || !ops.length) return;
      pending.current++;
      getBackend()
        .write(user.uid, ops)
        .catch((e) => {
          setError(`Could not save: ${errMsg(e)}`);
          setState(before);
        })
        .finally(() => pending.current--);
    },
    [user],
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
      setState((s) => ({
        ...s,
        [table]: (s[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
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
  const remove = useCallback(
    <K extends TableName>(table: K, id: string) => {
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
    },
    [commit],
  );

  const reorder = useCallback(
    <K extends TableName>(table: K, orderedIds: string[]) => {
      const before = stateRef.current;
      const ops: WriteOp[] = [];
      orderedIds.forEach((id, i) => {
        const row = (before[table] as { id: string; sort: number }[]).find((r) => r.id === id);
        if (row && row.sort !== i + 1) ops.push({ kind: "update", table, id, patch: { sort: i + 1 } });
      });
      setState((s) => ({
        ...s,
        [table]: (s[table] as { id: string; sort: number }[]).map((r) => {
          const i = orderedIds.indexOf(r.id);
          return i >= 0 ? { ...r, sort: i + 1 } : r;
        }),
      }));
      commit(ops, before);
    },
    [commit],
  );

  // ---------- Profile ----------
  const setProfile = useCallback(
    (patch: Partial<Profile>) => {
      setProfileState((p) => ({ ...(p ?? DEFAULT_PROFILE), ...patch }));
      if (patch.theme) applyTheme(patch.theme);
      if (patch.font) applyFont(patch.font);
      if (patch.icon_weight) applyIconWeight(patch.icon_weight);
      if (patch.density) applyDensity(patch.density);
      if (user && patch.share_profile === false)
        getBackend()
          .savePublicProfile(user.uid, null)
          .catch(() => {});
      if (user) {
        getBackend()
          .saveProfile(user.uid, patch)
          .catch((e) => setError(`Could not save settings: ${errMsg(e)}`));
      }
    },
    [user],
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
        name: "Semester 1",
        kind: "s1",
        start_date: null,
        end_date: null,
        sort: 1,
      });
      insert("terms", {
        year_id: year.id,
        name: "Semester 2",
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
    await getBackend().signOut();
  }, []);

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
    (minutes: number, courseId: string | null, efficiency?: number | null) => {
      if (minutes <= 0) return;
      insert("sessions", {
        course_id: courseId,
        minutes: Math.round(minutes),
        date: todayISO(),
        ended_at: new Date().toISOString(),
        ...(efficiency != null && { efficiency: Math.round(Math.max(0, Math.min(100, efficiency))) }),
      });
    },
    [insert],
  );

  // ---------- Sharing courses ----------
  const shareCourse = useCallback(
    async (courseId: string) => {
      const s = stateRef.current;
      const course = s.courses.find((c) => c.id === courseId);
      if (!course || !user) throw new Error("Course not found");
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
        ownerName: profileRef.current?.display_name || user.name || user.email || "A friend",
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
        // Lessons move To do → Done → Reviewed. Returns a chapter-like status for the confetti.
        if (!block.done) {
          if (ls.status === "reviewed") {
            update("blocks", block.id, { done: true, prev_status: null });
            return null;
          }
          const next = NEXT_LESSON_STATUS[ls.status];
          update("blocks", block.id, { done: true, prev_status: ls.status });
          update("lessons", ls.id, { status: next, status_at: new Date().toISOString() });
          return next === "reviewed" ? "mastered" : "ready";
        }
        update("blocks", block.id, { done: false, prev_status: null });
        const prev = block.prev_status as LessonStatus | null | undefined;
        if (prev && prev in NEXT_LESSON_STATUS && ls.status === NEXT_LESSON_STATUS[prev])
          update("lessons", ls.id, { status: prev });
        return null;
      }
      if (!block.done) {
        if (ch && ch.status !== "mastered") {
          const next = NEXT_CHAPTER_STATUS[ch.status];
          update("blocks", block.id, { done: true, prev_status: ch.status });
          update("chapters", ch.id, { status: next, status_at: new Date().toISOString() });
          return next;
        }
        update("blocks", block.id, { done: true, prev_status: null });
        return null;
      }
      update("blocks", block.id, { done: false, prev_status: null });
      const prev = block.prev_status as ChapterStatus | null | undefined;
      if (ch && prev && ch.status === NEXT_CHAPTER_STATUS[prev]) update("chapters", ch.id, { status: prev });
      return null;
    },
    [update, setTaskStatus],
  );

  const shareExams = useCallback(async () => {
    if (!user) throw new Error("Not signed in");
    const s = stateRef.current;
    const today = todayISO();
    const exams = s.exams
      .filter((e) => e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        course: e.title || s.courses.find((c) => c.id === e.course_id)?.name || "Exam",
        date: e.date,
        time: e.time,
        location: e.location,
      }));
    if (!exams.length) throw new Error("You have no upcoming exams to share.");
    const code = await getBackend().shareCourse({
      kind: "exams",
      owner: user.uid,
      ownerName: profileRef.current?.display_name || user.name || user.email || "A friend",
      name: "Exam schedule",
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
        throw new Error("No exam schedule found with that code.");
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
      // Leave your study room first (and close it if you made it).
      const room = profileRef.current?.room_code;
      if (room) {
        const b = getBackend();
        await b.setRoomMember(room, user.uid, null).catch(() => {});
        await b.deleteRoom(room).catch(() => {}); // only works if you are the owner
      }
      await getBackend().deleteAccount(user.uid, {
        password,
        sharedCodes: profileRef.current?.shared_codes ?? [],
      });
      setState(EMPTY);
      setProfileState(null);
    },
    [user],
  );

  const importSharedCourse = useCallback(
    async (code: string, yearId: string, period: Course["period"]) => {
      const shared = await getBackend().getSharedCourse(code);
      if (!shared) throw new Error("No course found with that code.");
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
          skipped.push(missing.length ? `${c.name} (+${missing.length} chapters)` : c.name);
          continue;
        }
        const course = insert("courses", {
          year_id: yearId,
          name: c.name,
          icon: c.icon,
          color: c.color,
          period,
          note: "",
          sort: nextSort(stateRef.current.courses),
        });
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
  const [studying, setStudyingState] = useState<PublicProfile["studying"]>(null);
  const setStudying = useCallback((info: { courseId: string | null; until: Date } | null) => {
    if (!info) return setStudyingState(null);
    const course = stateRef.current.courses.find((c) => c.id === info.courseId);
    setStudyingState({
      course: course?.name ?? null,
      since: new Date().toISOString(),
      until: info.until.toISOString(),
    });
  }, []);

  // Keep your public profile up to date while sharing is on (a few seconds after changes).
  const lastInvite = useRef("");
  useEffect(() => {
    if (!user || !profile) return;
    const backend = getBackend();
    if (!profile.share_profile) return;
    // A room invite goes out right away; other changes are bundled for a few seconds.
    const inviteKey = JSON.stringify(profile.room_invite ?? null) + (profile.room_code ?? "");
    const urgent = inviteKey !== lastInvite.current;
    lastInvite.current = inviteKey;
    const t = setTimeout(
      () => {
        const s = stateRef.current;
        const today = todayISO();
        const pub: PublicProfile = {
          uid: user.uid,
          name: profile.display_name || user.name || user.email?.split("@")[0] || "Student",
          photoURL: profile.photo || user.photoURL,
          studying,
          weekMinutes: weekMinutes(s.sessions),
          todayMinutes: minutesOn(s.sessions, today),
          streak: streak(s.sessions, studyTasks(s.tasks, s.contexts)).days,
          courses: [...s.courses]
            .sort(bySort)
            .slice(0, 30)
            .map((c) => {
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
          exams: profile.share_exams
            ? [...s.exams]
                .filter((e) => e.date >= today)
                .sort((a, b) => a.date.localeCompare(b.date))
                .slice(0, 20)
                .map((e) => {
                  const c = s.courses.find((x) => x.id === e.course_id);
                  return {
                    course: e.title || c?.name || "Exam",
                    icon: c ? (c.icon.startsWith("img:") ? "📘" : c.icon) : "",
                    date: e.date,
                    time: e.time,
                    location: e.location,
                  };
                })
            : [],
          room: profile.room_invite && profile.room_invite.code === profile.room_code ? profile.room_invite : null,
          updated_at: new Date().toISOString(),
        };
        backend.savePublicProfile(user.uid, pub).catch(() => {});
      },
      urgent ? 150 : 3000,
    );
    return () => clearTimeout(t);
  }, [user, profile, studying, state.sessions, state.chapters, state.lessons, state.courses, state.exams]);

  const addFriend = useCallback(
    async (code: string) => {
      const uid = code.trim();
      if (!uid || uid === user?.uid) return null;
      const [found] = await getBackend().getPublicProfiles([uid]);
      if (!found) return null;
      const friends = Array.from(new Set([...(profile?.friends ?? []), uid]));
      setProfile({ friends });
      return found;
    },
    [user, profile, setProfile],
  );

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
    reorder,
    addYear,
    setTermCourses,
    addWidget,
    signOut,
    setTaskStatus,
    addSession,
    setStudying,
    shareCourse,
    importSharedCourse,
    importCourses,
    exportData,
    toggleBlockDone,
    shareExams,
    importSharedExams,
    deleteAccount,
    addFriend,
    removeFriend,
  };

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>;
}
