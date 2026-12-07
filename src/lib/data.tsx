"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "./supabase/client";
import { applyTheme } from "./themes";
import { todayISO, uid } from "./dates";
import type {
  Chapter,
  Context,
  Course,
  Profile,
  Task,
  Term,
  TermCourse,
  Widget,
  WidgetType,
  WidgetConfigs,
  Year,
} from "./types";

type Rows = {
  contexts: Context;
  years: Year;
  terms: Term;
  courses: Course;
  chapters: Chapter;
  tasks: Task;
  widgets: Widget;
};
type TableName = keyof Rows;
type State = { [K in TableName]: Rows[K][] } & { term_courses: TermCourse[] };

const EMPTY: State = {
  contexts: [],
  years: [],
  terms: [],
  courses: [],
  chapters: [],
  tasks: [],
  widgets: [],
  term_courses: [],
};

const bySort = <T extends { sort: number }>(a: T, b: T) => a.sort - b.sort;

interface DataApi extends State {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  notAllowed: boolean;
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
  addYear: (name: string) => Promise<void>;
  setTermCourses: (termId: string, courseIds: string[]) => void;
  addWidget: <T extends WidgetType>(type: T, config?: WidgetConfigs[T]) => void;
  signOut: () => Promise<void>;
}

// First sign-in: create a profile, a school year with two semesters,
// a few starter contexts and the default sidebar widgets.
async function seedNewUser(supabase: SupabaseClient): Promise<Profile | null> {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const yearId = uid();
  const s1 = uid();
  const s2 = uid();
  await supabase.from("years").insert({ id: yearId, name: `${startYear}–${startYear + 1}`, sort: 1 });
  await supabase.from("terms").insert([
    { id: s1, year_id: yearId, name: "Semester 1", kind: "s1", sort: 1 },
    { id: s2, year_id: yearId, name: "Semester 2", kind: "s2", sort: 2 },
  ]);
  await supabase.from("contexts").insert([
    { name: "Personal", type: "personal", icon: "🏠", color: "orange", sort: 1 },
    { name: "Chores", type: "personal", icon: "🧹", color: "brown", sort: 2 },
  ]);
  await supabase.from("widgets").insert([
    { type: "countdown", config: { title: "", useTerm: true }, sort: 1 },
    { type: "links", config: { items: [] }, sort: 2 },
    { type: "progress", config: { title: "Progress" }, sort: 3 },
  ]);
  const month = now.getMonth();
  const active = month >= 1 && month <= 6 ? s2 : s1;
  const { data } = await supabase
    .from("profiles")
    .insert({ theme: "light", active_term_id: active })
    .select("*")
    .single();
  return data as Profile | null;
}

const DataContext = createContext<DataApi | null>(null);

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}

export function nextSort(list: { sort: number }[]) {
  return list.length ? Math.max(...list.map((r) => r.sort)) + 1 : 1;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const [state, setState] = useState<State>(EMPTY);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notAllowed, setNotAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // All writes go through one queue so they reach the database in order
  // (for example a new course is saved before its first chapter).
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const write = useCallback(
    (run: () => PromiseLike<{ error: { message: string } | null }>, onError: (msg: string) => void) => {
      queue.current = queue.current.then(async () => {
        try {
          const { error } = await run();
          if (error) onError(error.message);
        } catch (e) {
          onError(e instanceof Error ? e.message : "Network error");
        }
      });
    },
    [],
  );

  const fail = useCallback((msg: string, rollback?: State) => {
    setError(msg);
    if (rollback) setState(rollback);
  }, []);

  // ---------- Load everything ----------
  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setLoading(false);
      return;
    }
    setUser(auth.user);

    const { data: allowed } = await supabase.rpc("is_allowed");
    if (!allowed) {
      setNotAllowed(true);
      setLoading(false);
      return;
    }

    let { data: prof } = await supabase.from("profiles").select("*").maybeSingle();
    if (!prof) {
      prof = await seedNewUser(supabase);
    }

    const tables: TableName[] = ["contexts", "years", "terms", "courses", "chapters", "tasks", "widgets"];
    const results = await Promise.all([
      ...tables.map((t) => supabase.from(t).select("*").order("sort")),
      supabase.from("term_courses").select("term_id, course_id"),
    ]);
    const firstError = results.find((r) => r.error)?.error;
    if (firstError) setError(firstError.message);

    const next = { ...EMPTY } as State;
    tables.forEach((t, i) => {
      (next as Record<string, unknown>)[t] = results[i].data ?? [];
    });
    next.term_courses = (results[tables.length].data as TermCourse[]) ?? [];
    setState(next);
    if (prof) {
      setProfileState(prof as Profile);
      applyTheme((prof as Profile).theme);
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // ---------- Generic optimistic CRUD ----------
  const insert = useCallback(
    <K extends TableName>(table: K, row: Partial<Rows[K]>) => {
      const before = stateRef.current;
      const full = { id: uid(), ...row } as Rows[K];
      if ("sort" in (full as object) === false || (full as { sort?: number }).sort === undefined) {
        (full as { sort?: number }).sort = nextSort(before[table] as { sort: number }[]);
      }
      if (table === "tasks") {
        (full as Task).created_at ??= new Date().toISOString();
      }
      setState((s) => ({ ...s, [table]: [...s[table], full] }));
      write(
        () => supabase.from(table).insert(full),
        (msg) => fail(`Could not save: ${msg}`, before),
      );
      return full;
    },
    [supabase, fail, write],
  );

  const update = useCallback(
    <K extends TableName>(table: K, id: string, patch: Partial<Rows[K]>) => {
      const before = stateRef.current;
      setState((s) => ({
        ...s,
        [table]: (s[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)),
      }));
      write(
        () =>
          supabase
            .from(table)
            .update(patch as never)
            .eq("id", id),
        (msg) => fail(`Could not save: ${msg}`, before),
      );
    },
    [supabase, fail, write],
  );

  const remove = useCallback(
    <K extends TableName>(table: K, id: string) => {
      const before = stateRef.current;
      setState((s) => {
        const next = { ...s, [table]: (s[table] as { id: string }[]).filter((r) => r.id !== id) } as State;
        // Mirror the database's cascades so the screen stays consistent.
        if (table === "courses") {
          next.chapters = s.chapters.filter((c) => c.course_id !== id);
          next.term_courses = s.term_courses.filter((tc) => tc.course_id !== id);
          next.tasks = s.tasks.map((t) => (t.course_id === id ? { ...t, course_id: null } : t));
        }
        if (table === "contexts") {
          next.tasks = s.tasks.map((t) => (t.context_id === id ? { ...t, context_id: null } : t));
        }
        if (table === "years") {
          const termIds = new Set(s.terms.filter((t) => t.year_id === id).map((t) => t.id));
          const courseIds = new Set(s.courses.filter((c) => c.year_id === id).map((c) => c.id));
          next.terms = s.terms.filter((t) => t.year_id !== id);
          next.courses = s.courses.filter((c) => c.year_id !== id);
          next.chapters = s.chapters.filter((c) => !courseIds.has(c.course_id));
          next.term_courses = s.term_courses.filter((tc) => !termIds.has(tc.term_id));
          next.tasks = s.tasks.map((t) => (t.course_id && courseIds.has(t.course_id) ? { ...t, course_id: null } : t));
        }
        if (table === "terms") {
          next.term_courses = s.term_courses.filter((tc) => tc.term_id !== id);
        }
        return next;
      });
      write(
        () => supabase.from(table).delete().eq("id", id),
        (msg) => fail(`Could not delete: ${msg}`, before),
      );
    },
    [supabase, fail, write],
  );

  const reorder = useCallback(
    <K extends TableName>(table: K, orderedIds: string[]) => {
      orderedIds.forEach((id, i) => {
        const row = (stateRef.current[table] as { id: string; sort: number }[]).find((r) => r.id === id);
        if (row && row.sort !== i + 1) update(table, id, { sort: i + 1 } as Partial<Rows[K]>);
      });
    },
    [update],
  );

  // ---------- Profile ----------
  const setProfile = useCallback(
    (patch: Partial<Profile>) => {
      setProfileState((p) => (p ? { ...p, ...patch } : p));
      if (patch.theme) applyTheme(patch.theme);
      if (user) {
        write(
          () => supabase.from("profiles").update(patch).eq("user_id", user.id),
          (msg) => fail(`Could not save settings: ${msg}`),
        );
      }
    },
    [supabase, user, fail, write],
  );

  const setActiveTerm = useCallback((id: string) => setProfile({ active_term_id: id }), [setProfile]);

  // ---------- Years & terms ----------
  const addYear = useCallback(
    async (name: string) => {
      const year = insert("years", { name, sort: nextSort(stateRef.current.years) });
      insert("terms", { year_id: year.id, name: "Semester 1", kind: "s1", sort: 1 });
      insert("terms", { year_id: year.id, name: "Semester 2", kind: "s2", sort: 2 });
    },
    [insert],
  );

  const setTermCourses = useCallback(
    (termId: string, courseIds: string[]) => {
      const before = stateRef.current;
      const current = new Set(before.term_courses.filter((tc) => tc.term_id === termId).map((tc) => tc.course_id));
      const wanted = new Set(courseIds);
      const toAdd = courseIds.filter((id) => !current.has(id));
      const toRemove = [...current].filter((id) => !wanted.has(id));
      setState((s) => ({
        ...s,
        term_courses: [
          ...s.term_courses.filter((tc) => tc.term_id !== termId),
          ...courseIds.map((course_id) => ({ term_id: termId, course_id })),
        ],
      }));
      if (toAdd.length) {
        write(
          () => supabase.from("term_courses").insert(toAdd.map((course_id) => ({ term_id: termId, course_id }))),
          (msg) => fail(`Could not save: ${msg}`, before),
        );
      }
      if (toRemove.length) {
        write(
          () => supabase.from("term_courses").delete().eq("term_id", termId).in("course_id", toRemove),
          (msg) => fail(`Could not save: ${msg}`, before),
        );
      }
    },
    [supabase, fail, write],
  );

  const addWidget = useCallback(
    <T extends WidgetType>(type: T, config?: WidgetConfigs[T]) => {
      insert("widgets", { type, config: config ?? {} } as Partial<Widget>);
    },
    [insert],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }, [supabase, router]);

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
      term_courses: state.term_courses,
    }),
    [state],
  );

  const activeTerm = useMemo(() => {
    const byId = sorted.terms.find((t) => t.id === profile?.active_term_id);
    if (byId) return byId;
    // Fallback: a semester that contains today, otherwise the first one.
    if (!sorted.terms.length) return null;
    const today = todayISO();
    return (
      sorted.terms.find((t) => t.start_date && t.end_date && t.start_date <= today && today <= t.end_date) ??
      sorted.terms[0] ??
      null
    );
  }, [sorted.terms, profile?.active_term_id]);

  const coursesForTerm = useCallback(
    (term: Term | null) => {
      if (!term) return [];
      if (term.kind === "custom") {
        const ids = new Set(sorted.term_courses.filter((tc) => tc.term_id === term.id).map((tc) => tc.course_id));
        return sorted.courses.filter((c) => ids.has(c.id));
      }
      return sorted.courses.filter(
        (c) => c.year_id === term.year_id && (c.period === term.kind || c.period === "year"),
      );
    },
    [sorted.courses, sorted.term_courses],
  );

  const api: DataApi = {
    ...sorted,
    user,
    profile,
    loading,
    notAllowed,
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
