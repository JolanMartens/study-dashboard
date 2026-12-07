/**
 * Demo mode: a tiny in-browser stand-in for Supabase so you can try the UI
 * without a database. Turn it on with NEXT_PUBLIC_DEMO_MODE=1 in .env.local.
 * Data is kept in localStorage in this browser only. Never used in production.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type DB = Record<string, Row[]>;
const KEY = "study-dashboard-demo";
const USER_ID = "00000000-0000-0000-0000-000000000001";

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const db = seed();
  save(db);
  return db;
}
function save(db: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {}
}

const id = () => crypto.randomUUID();

function seed(): DB {
  const now = new Date();
  const y0 = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const yearId = id();
  const s1 = id();
  const s2 = id();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (n: number) => iso(new Date(now.getTime() + n * 86400000));

  const courseDefs: [string, string, string, string, [string, string][]][] = [
    [
      "Systeem en netwerkbeheer",
      "🗂️",
      "purple",
      "s1",
      [
        ["Linux basis", "ready"],
        ["Bash scripting", "ready"],
        ["Windows server and DNS", "ready"],
        ["Linux server", "ready"],
        ["Netwerken", "ready"],
        ["Powershell scripting", "todo"],
      ],
    ],
    [
      "Complex Digitaal Ontwerp",
      "⚙️",
      "blue",
      "s1",
      [
        ["Topic 1: Complex digitaal ontwerp concepten", "todo"],
        ["Topic 2: Design flow en intro tot VHDL", "todo"],
        ["Topic 3: Platvormen", "todo"],
        ["Topic 4: Finite State Machines", "todo"],
        ["Topic 5: Geheugens", "todo"],
      ],
    ],
    [
      "Ingenieur en Economie",
      "💶",
      "orange",
      "s1",
      [
        ["Analyse van de jaarrekening", "active"],
        ["Investeringsanalyse", "todo"],
        ["Kostprijscalculatie: basisbegrippen", "todo"],
      ],
    ],
    [
      "Transmissie van Digitale Systemen",
      "📡",
      "green",
      "s1",
      [
        ["Chapter 1 Introduction to transmission lines", "todo"],
        ["Chapter 2 The Lossless Transmission Line", "todo"],
        ["Chapter 3 Smith Diagram", "todo"],
        ["Chapter 4 Lines with small losses", "todo"],
        ["Chapter 5 Transients - TDR", "todo"],
      ],
    ],
    [
      "Warmte en Stromingen",
      "🔥",
      "red",
      "year",
      [
        ["Geleiding", "mastered"],
        ["Convectie", "ready"],
        ["Straling", "active"],
        ["Warmtewisselaars", "todo"],
      ],
    ],
  ];
  const courses: Row[] = [];
  const chapters: Row[] = [];
  courseDefs.forEach(([name, icon, color, period, chs], i) => {
    const cid = id();
    courses.push({ id: cid, user_id: USER_ID, year_id: yearId, name, icon, color, period, note: "", sort: i + 1 });
    chs.forEach(([title, status], j) =>
      chapters.push({ id: id(), user_id: USER_ID, course_id: cid, title, status, sort: j + 1 }),
    );
  });
  const personal = id();
  const chores = id();
  return {
    profiles: [{ user_id: USER_ID, theme: "light", active_term_id: s1, course_columns: 2 }],
    years: [{ id: yearId, user_id: USER_ID, name: `${y0}–${y0 + 1}`, sort: 1 }],
    terms: [
      {
        id: s1,
        user_id: USER_ID,
        year_id: yearId,
        name: "Semester 1",
        kind: "s1",
        start_date: `${y0}-09-21`,
        end_date: `${y0}-12-20`,
        sort: 1,
      },
      {
        id: s2,
        user_id: USER_ID,
        year_id: yearId,
        name: "Semester 2",
        kind: "s2",
        start_date: `${y0 + 1}-02-09`,
        end_date: `${y0 + 1}-05-16`,
        sort: 2,
      },
    ],
    contexts: [
      { id: personal, user_id: USER_ID, name: "Personal", type: "personal", icon: "🏠", color: "orange", sort: 1 },
      { id: chores, user_id: USER_ID, name: "Chores", type: "personal", icon: "🧹", color: "brown", sort: 2 },
      { id: id(), user_id: USER_ID, name: "Lab prep", type: "academic", icon: "🧪", color: "blue", sort: 3 },
      { id: id(), user_id: USER_ID, name: "Bachelor project", type: "project", icon: "🎓", color: "purple", sort: 4 },
    ],
    courses,
    chapters,
    term_courses: [],
    tasks: [
      {
        id: id(),
        user_id: USER_ID,
        title: "Reserveer boeken toren",
        status: "todo",
        context_id: personal,
        course_id: null,
        priority: "urgent",
        due_date: plus(0),
        sort: 1,
        completed_at: null,
        created_at: now.toISOString(),
      },
      {
        id: id(),
        user_id: USER_ID,
        title: "Cadeau nieuwjaar",
        status: "active",
        context_id: personal,
        course_id: null,
        priority: "high",
        due_date: plus(1),
        sort: 2,
        completed_at: null,
        created_at: now.toISOString(),
      },
      {
        id: id(),
        user_id: USER_ID,
        title: "Project SNB",
        status: "todo",
        context_id: null,
        course_id: courses[0].id,
        priority: "normal",
        due_date: plus(9),
        sort: 3,
        completed_at: null,
        created_at: now.toISOString(),
      },
      {
        id: id(),
        user_id: USER_ID,
        title: "Camera fixen",
        status: "todo",
        context_id: chores,
        course_id: null,
        priority: "low",
        due_date: null,
        sort: 4,
        completed_at: null,
        created_at: now.toISOString(),
      },
      {
        id: id(),
        user_id: USER_ID,
        title: "Labo verslag indienen",
        status: "done",
        context_id: null,
        course_id: courses[1].id,
        priority: "high",
        due_date: plus(-2),
        sort: 5,
        completed_at: now.toISOString(),
        created_at: now.toISOString(),
      },
    ],
    widgets: [
      {
        id: id(),
        user_id: USER_ID,
        type: "countdown",
        config: { useTerm: true, bg: "#ffffff", color: "#111827" },
        sort: 1,
      },
      {
        id: id(),
        user_id: USER_ID,
        type: "links",
        config: {
          items: [
            { id: id(), label: "GitLab", url: "https://gitlab.com", icon: "🦊" },
            { id: id(), label: "Toledo", url: "https://toledo.kuleuven.be", icon: "🎓" },
            { id: id(), label: "KanbanFlow", url: "https://kanbanflow.com", icon: "📋" },
          ],
        },
        sort: 2,
      },
      { id: id(), user_id: USER_ID, type: "progress", config: { title: "Progress" }, sort: 3 },
      {
        id: id(),
        user_id: USER_ID,
        type: "checklist",
        config: {
          title: "Today",
          items: [
            { id: id(), text: "Review chapter 3", done: true },
            { id: id(), text: "Email lab partner", done: false },
          ],
        },
        sort: 4,
      },
    ],
  };
}

type Filter = (r: Row) => boolean;

class Query implements PromiseLike<{ data: unknown; error: null }> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private mode: "one" | "maybe" | null = null;
  private orderBy: string | null = null;
  constructor(private table: string) {}

  select() {
    return this;
  }
  order(col: string) {
    this.orderBy = col;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = "insert";
    this.payload = rows;
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[col]));
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }
  single() {
    this.mode = "one";
    return this;
  }

  private run() {
    const db = load();
    const rows = (db[this.table] ??= []);
    const match = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[] = [];
    if (this.op === "insert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((r) => ({
        ...(this.table === "term_courses" || this.table === "profiles" ? {} : { id: id() }),
        user_id: USER_ID,
        ...r,
      }));
      rows.push(...list);
      out = list;
    } else if (this.op === "update") {
      rows.forEach((r, i) => match(r) && (rows[i] = { ...r, ...(this.payload as Row) }));
      out = rows.filter(match);
    } else if (this.op === "delete") {
      db[this.table] = rows.filter((r) => !match(r));
      cascade(db, this.table, rows.filter(match));
    } else {
      out = rows.filter(match);
      if (this.orderBy) out = [...out].sort((a, b) => Number(a[this.orderBy!]) - Number(b[this.orderBy!]));
    }
    if (this.op !== "select") save(db);
    const data = this.mode ? (out[0] ?? null) : out;
    return { data: structuredClone(data), error: null };
  }

  then<A = { data: unknown; error: null }, B = never>(
    ok?: ((v: { data: unknown; error: null }) => A | PromiseLike<A>) | null,
    bad?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.run()).then(ok, bad);
  }
}

function cascade(db: DB, table: string, removed: Row[]) {
  const ids = new Set(removed.map((r) => r.id));
  const drop = (t: string, col: string) => {
    const gone = (db[t] ?? []).filter((r) => ids.has(r[col]));
    db[t] = (db[t] ?? []).filter((r) => !ids.has(r[col]));
    return gone;
  };
  if (table === "years") {
    const terms = drop("terms", "year_id");
    const courses = drop("courses", "year_id");
    cascade(db, "terms", terms);
    cascade(db, "courses", courses);
  }
  if (table === "courses") {
    drop("chapters", "course_id");
    drop("term_courses", "course_id");
  }
  if (table === "terms") drop("term_courses", "term_id");
}

export function createDemoClient(): SupabaseClient {
  const user = {
    id: USER_ID,
    email: "demo@example.com",
    user_metadata: { full_name: "Demo user" },
  };
  const client = {
    from: (t: string) => new Query(t),
    rpc: async () => ({ data: true, error: null }),
    auth: {
      getUser: async () => ({ data: { user }, error: null }),
      signOut: async () => {
        localStorage.removeItem(KEY);
        return { error: null };
      },
      signInWithOAuth: async () => {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/";
        return { data: {}, error: null };
      },
    },
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: null, error: null }),
        upload: async () => ({ data: null, error: { message: "Uploads are off in demo mode. Paste an image link." } }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  };
  return client as unknown as SupabaseClient;
}
