"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getBackend, type AppUser, type Row, type TableName, type WriteOp } from "./backend";
import { applyFont, applyIconWeight, applyTheme } from "./themes";
import { todayISO, uid } from "./dates";
import type { Chapter, Context, Course, Profile, Task, Term, Widget, WidgetConfigs, WidgetType, Year } from "./types";

type Rows = {
  contexts: Context;
  years: Year;
  terms: Term;
  courses: Course;
  chapters: Chapter;
  tasks: Task;
  widgets: Widget;
};
type State = { [K in TableName]: Rows[K][] };

const EMPTY: State = { contexts: [], years: [], terms: [], courses: [], chapters: [], tasks: [], widgets: [] };
const DEFAULT_PROFILE: Profile = { theme: "light", active_term_id: null, course_columns: 2 };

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
  addWidget: <T extends WidgetType>(type: T, config?: WidgetConfigs[T]) => void;
  signOut: () => Promise<void>;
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
    set("years", { id: yearId, name: `${startYear}–${startYear + 1}`, sort: 1 }),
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
    set("contexts", { name: "Personal", type: "personal", icon: "🏠", color: "orange", sort: 1 }),
    set("contexts", { name: "Chores", type: "personal", icon: "🧹", color: "brown", sort: 2 }),
    set("widgets", { type: "countdown", config: { useTerm: true }, sort: 1 }),
    set("widgets", { type: "links", config: { items: [] }, sort: 2 }),
    set("widgets", { type: "progress", config: { title: "Progress" }, sort: 3 }),
  ];
  const month = now.getMonth();
  const profile = { ...DEFAULT_PROFILE, active_term_id: month >= 1 && month <= 6 ? s2 : s1 };
  return { profile, ops };
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfileState] = useState<Profile | null>(null);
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
      } catch (e) {
        setError(`Could not load your data: ${errMsg(e)}`);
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
      const full = { id: uid(), ...row } as Rows[K] & { sort?: number; created_at?: string };
      if (full.sort === undefined) full.sort = nextSort(before[table]);
      if (table === "tasks") full.created_at ??= new Date().toISOString();
      // Keep the ref current so several inserts in a row see each other.
      stateRef.current = { ...stateRef.current, [table]: [...stateRef.current[table], full] };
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
      commit([{ kind: "update", table, id, patch: patch as Record<string, unknown> }], before);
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
      if (courseIds.length) {
        const cs = new Set(courseIds);
        del(
          "chapters",
          s.chapters.filter((c) => cs.has(c.course_id)).map((c) => c.id),
        );
        s.tasks
          .filter((t) => t.course_id && cs.has(t.course_id))
          .forEach((t) => ops.push({ kind: "update", table: "tasks", id: t.id, patch: { course_id: null } }));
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
          .forEach((t) => ops.push({ kind: "update", table: "tasks", id: t.id, patch: { context_id: null } }));
      }
      ops.push({ kind: "delete", table, id });

      // Apply the same changes to the screen.
      const next = { ...s } as unknown as Record<TableName, Row[]>;
      for (const op of ops) {
        if (op.kind === "delete") next[op.table] = next[op.table].filter((r) => r.id !== op.id);
        if (op.kind === "update")
          next[op.table] = next[op.table].map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
      }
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
      const year = insert("years", { name, sort: nextSort(stateRef.current.years) });
      insert("terms", { year_id: year.id, name: "Semester 1", kind: "s1", start_date: null, end_date: null, sort: 1 });
      insert("terms", { year_id: year.id, name: "Semester 2", kind: "s2", start_date: null, end_date: null, sort: 2 });
    },
    [insert],
  );

  const setTermCourses = useCallback(
    (termId: string, courseIds: string[]) => update("terms", termId, { course_ids: courseIds }),
    [update],
  );

  const addWidget = useCallback(
    <T extends WidgetType>(type: T, config?: WidgetConfigs[T]) => {
      insert("widgets", { type, config: config ?? {} } as Partial<Widget>);
    },
    [insert],
  );

  const signOut = useCallback(async () => {
    await getBackend().signOut();
  }, []);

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

  const api: DataApi = {
    ...sorted,
    user,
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
  };

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>;
}
