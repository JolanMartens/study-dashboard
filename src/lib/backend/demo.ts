/**
 * Demo mode: a tiny in-browser stand-in for Firebase so you can try the UI
 * without an account. Turn it on with NEXT_PUBLIC_DEMO_MODE=1 in .env.local.
 * Data is kept in localStorage in this browser only. Never used in production.
 */
import type { KairosTester } from "../kairos";
import type { Profile } from "../types";
import type { RoomMe } from "../roomMe";
import {
  TABLES,
  type AppUser,
  type Backend,
  type PublicProfile,
  type SharedCourse,
  type StudyRoom,
  type TableName,
} from "./types";

type Row = Record<string, unknown>;
type DB = { profile?: Row } & Partial<Record<TableName, Row[]>>;
const KEY = "study-dashboard-demo";
const USER_ID = "demo-user";

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const db = seed() as DB;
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
  const lessons: Row[] = [];
  courseDefs.forEach(([name, icon, color, period, chs], i) => {
    const cid = id();
    courses.push({
      id: cid,
      year_id: yearId,
      name,
      icon,
      color,
      period,
      note: "",
      sort: i + 1,
    });
    chs.forEach(([title, status], j) => chapters.push({ id: id(), course_id: cid, title, status, sort: j + 1 }));
    // One course tracks lessons too, so that part of the app has something to show.
    if (name === "Warmte en Stromingen") {
      courses[courses.length - 1].track_lessons = true;
      const chIds = chapters.filter((c) => c.course_id === cid).map((c) => c.id);
      (
        [
          ["Les 1: Inleiding", "10-01", "reviewed", [0]],
          ["Les 2: Geleiding", "10-15", "done", [0]],
          ["Les 3: Convectie", "11-05", "done", [1]],
          ["Les 4: Straling", "11-19", "todo", [1, 2]],
          ["Les 5: Warmtewisselaars", "12-03", "todo", [3]],
          ["Les 6: Herhaling", null, "todo", []],
        ] as const
      ).forEach(([title, date, status, idx], j) =>
        lessons.push({
          id: id(),
          course_id: cid,
          title,
          date,
          status,
          chapter_ids: idx.map((k) => chIds[k]),
          sort: j + 1,
        }),
      );
    }
  });
  const personal = id();
  const chores = id();
  // A few weeks of focus sessions so the streak, weekly and goal widgets have something to show.
  const sessions: Row[] = [];
  // Roughly four months, more on weekdays, mostly afternoons and evenings.
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let d = 120; d >= 0; d--) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (rnd() < (weekend ? 0.55 : 0.2)) continue;
    const date = iso(day);
    const n = 1 + Math.floor(rnd() * (weekend ? 2 : 5));
    let hour = [9, 13, 14, 16, 19, 20][Math.floor(rnd() * 6)];
    for (let k = 0; k < n; k++) {
      const c = courses[Math.floor(rnd() * courses.length)];
      const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 25 + 30 * k);
      sessions.push({
        id: id(),
        course_id: c.id,
        minutes: 25,
        date,
        ended_at: end.toISOString(),
        sort: sessions.length + 1,
      });
      if (k % 2 === 1) hour++;
    }
  }
  return {
    sessions,
    images: [],
    exams: [
      {
        id: id(),
        course_id: courses[1].id,
        date: iso(new Date(now.getTime() + 9 * 86400000)),
        time: "08:30",
        location: "Aula A",
        sort: 1,
      },
      {
        id: id(),
        course_id: courses[3].id,
        date: iso(new Date(now.getTime() + 16 * 86400000)),
        time: "13:30",
        sort: 2,
      },
    ],
    profile: {
      theme: "light",
      active_term_id: s1,
      course_columns: 2,
      friends: ["DEMOFRIEND1", "DEMOFRIEND2", "DEMOFRIEND3"],
      timetable: [
        {
          id: id(),
          title: "",
          course_id: courses[0].id,
          weekday: 1,
          start: "08:30",
          end: "10:30",
          location: "B.2.15",
          kind: "lecture",
          color: courses[0].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[1].id,
          weekday: 1,
          start: "13:30",
          end: "16:30",
          location: "Lab 3",
          kind: "lab",
          color: courses[1].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[2].id,
          weekday: 2,
          start: "10:45",
          end: "12:45",
          location: "Aula A",
          kind: "lecture",
          color: courses[2].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[3].id,
          weekday: 3,
          start: "08:30",
          end: "10:30",
          location: "C.1.02",
          kind: "lecture",
          color: courses[3].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[3].id,
          weekday: 3,
          start: "10:45",
          end: "12:45",
          location: "C.1.02",
          kind: "exercise",
          color: courses[3].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[4].id,
          weekday: 4,
          start: "13:30",
          end: "15:30",
          location: "Aula B",
          kind: "lecture",
          color: courses[4].color,
        },
        {
          id: id(),
          title: "",
          course_id: courses[1].id,
          weekday: 5,
          start: "08:30",
          end: "10:30",
          location: "B.2.15",
          kind: "lecture",
          color: courses[1].color,
        },
      ],
    },
    years: [{ id: yearId, name: `${y0}–${y0 + 1}`, sort: 1 }],
    terms: [
      {
        id: s1,
        year_id: yearId,
        name: "Semester 1",
        kind: "s1",
        start_date: `${y0}-09-21`,
        end_date: `${y0}-12-20`,
        sort: 1,
      },
      {
        id: s2,
        year_id: yearId,
        name: "Semester 2",
        kind: "s2",
        start_date: `${y0 + 1}-02-09`,
        end_date: `${y0 + 1}-05-16`,
        sort: 2,
      },
    ],
    contexts: [
      {
        id: personal,
        name: "Personal",
        type: "personal",
        icon: "🏠",
        color: "orange",
        sort: 1,
      },
      {
        id: chores,
        name: "Chores",
        type: "personal",
        icon: "🧹",
        color: "brown",
        sort: 2,
      },
      {
        id: id(),
        name: "Lab prep",
        type: "academic",
        icon: "🧪",
        color: "blue",
        sort: 3,
      },
      {
        id: id(),
        name: "Bachelor project",
        type: "project",
        icon: "🎓",
        color: "purple",
        sort: 4,
      },
    ],
    courses,
    chapters,
    lessons,
    tasks: [
      {
        id: id(),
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
        type: "countdown",
        config: { useTerm: true, bg: "#ffffff", color: "#111827" },
        sort: 1,
      },
      {
        id: id(),
        type: "links",
        config: {
          items: [
            {
              id: id(),
              label: "GitLab",
              url: "https://gitlab.com",
              icon: "🦊",
            },
            {
              id: id(),
              label: "Toledo",
              url: "https://toledo.kuleuven.be",
              icon: "🎓",
            },
            {
              id: id(),
              label: "KanbanFlow",
              url: "https://kanbanflow.com",
              icon: "📋",
            },
          ],
        },
        sort: 2,
      },
      { id: id(), type: "progress", config: { title: "Progress" }, sort: 3 },
      {
        id: id(),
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
      { id: id(), type: "pomodoro", config: {}, sort: 5 },
      {
        id: id(),
        type: "habits",
        config: {
          habits: [
            { id: "h1", name: "Drink water", icon: "💧", color: "blue" },
            { id: "h2", name: "Read 20 min", icon: "📖", color: "purple" },
            { id: "h3", name: "Sport", icon: "🏃", color: "green" },
          ],
          log: Object.fromEntries(
            Array.from({ length: 10 }, (_, i) => [
              iso(new Date(now.getTime() - (i + 1) * 86400000)),
              ["h1", "h2", "h3"].filter((_, j) => (i + j) % 3 !== 0),
            ]),
          ),
        },
        sort: 6,
      },
      {
        id: id(),
        type: "reading",
        config: {
          books: [
            {
              id: "b1",
              title: "Atomic Habits",
              author: "James Clear",
              page: 142,
              total: 320,
              status: "reading",
              color: "orange",
            },
            {
              id: "b2",
              title: "Dune",
              author: "Frank Herbert",
              page: 412,
              total: 412,
              status: "reading",
              color: "yellow",
            },
          ],
        },
        sort: 7,
      },
      { id: id(), type: "ambient", config: {}, sort: 8 },
      { id: id(), type: "classes", config: {}, sort: 0.4 },
      { id: id(), type: "todayplan", config: {}, sort: 0.5 },
      { id: id(), type: "exams", config: {}, sort: 0.6 },
    ],
  };
}

const FRIENDS_KEY = KEY + "-public";
const SHARED_KEY = KEY + "-shared";
const ROOMS_KEY = KEY + "-rooms";
const ROOM_ME_KEY = KEY + "-room-me";
const KAIROS_KEY = KEY + "-kairos";
/** Demo rooms live in this browser; other tabs see changes through the storage event. */
const roomWatchers = new Set<() => void>();
const roomMeWatchers = new Set<() => void>();
function readRooms() {
  return readJSON<Record<string, StudyRoom>>(ROOMS_KEY, {});
}
function writeRooms(all: Record<string, StudyRoom>) {
  localStorage.setItem(ROOMS_KEY, JSON.stringify(all));
  roomWatchers.forEach((f) => f());
}
function readJSON<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function demoFriends(): Record<string, PublicProfile> {
  const now = new Date();
  const mk = (
    uid: string,
    name: string,
    week: number,
    today: number,
    streak: number,
    studying: boolean,
  ): PublicProfile => ({
    uid,
    name,
    photoURL: null,
    studying: studying
      ? {
          course: "Complex Digitaal Ontwerp",
          since: new Date(now.getTime() - 9 * 60000).toISOString(),
          until: new Date(now.getTime() + 16 * 60000).toISOString(),
        }
      : null,
    weekMinutes: week,
    todayMinutes: today,
    live: studying ? [{ ms: 0, since: now.getTime() - 9 * 60000, until: now.getTime() + 16 * 60000 }] : [],
    streak,
    term: "Semester 1",
    courses: [
      {
        name: "Complex Digitaal Ontwerp",
        icon: "⚙️",
        total: 8,
        ready: 3,
        mastered: 1,
        lessons: { total: 9, done: 4, reviewed: 2 },
      },
      {
        name: "Transmissie van Digitale Systemen",
        icon: "📡",
        total: 10,
        ready: 2,
        mastered: 0,
      },
    ],
    exams: [
      {
        course: "Complex Digitaal Ontwerp",
        icon: "⚙️",
        date: new Date(now.getTime() + 12 * 86400000).toISOString().slice(0, 10),
        time: "09:00",
      },
      {
        course: "Transmissie van Digitale Systemen",
        date: new Date(now.getTime() + 19 * 86400000).toISOString().slice(0, 10),
      },
    ],
    updated_at: now.toISOString(),
  });
  return {
    DEMOFRIEND1: { ...mk("DEMOFRIEND1", "Annabella", 410, 75, 12, true), seen: now.getTime() },
    // Online, but no timer running.
    DEMOFRIEND2: { ...mk("DEMOFRIEND2", "Robbe", 180, 0, 3, false), seen: now.getTime() - 60000 },
    // In a study room.
    DEMOFRIEND3: {
      ...mk("DEMOFRIEND3", "Lotte", 260, 40, 5, false),
      seen: now.getTime() - 30000,
      live: [{ ms: 0, since: now.getTime() - 14 * 60000, until: now.getTime() + 36 * 60000 }],
      inRoom: {
        name: "Blok week",
        phase: "focus",
        running: true,
        away: false,
        since: now.getTime() - 14 * 60000,
        course: "Transmissie van Digitale Systemen",
      },
    },
  };
}

const DEMO_USER: AppUser = {
  uid: USER_ID,
  email: "demo@example.com",
  name: "Demo user",
  photoURL: null,
};

export function createDemoBackend(): Backend {
  const listeners = new Set<(u: AppUser | null) => void>();
  const signedIn = () => localStorage.getItem(KEY + "-signed-out") !== "1";
  const emit = () => listeners.forEach((cb) => cb(signedIn() ? DEMO_USER : null));
  const signIn = async () => {
    localStorage.removeItem(KEY + "-signed-out");
    emit();
  };

  return {
    onAuth(cb) {
      listeners.add(cb);
      queueMicrotask(() => cb(signedIn() ? DEMO_USER : null));
      return () => listeners.delete(cb);
    },
    signInWithGoogle: signIn,
    signInWithEmail: signIn,
    signUpWithEmail: signIn,
    resetPassword: async () => {},
    reauthKind: () => "none" as const,
    async deleteAccount() {
      for (const k of [KEY, FRIENDS_KEY, SHARED_KEY, ROOMS_KEY, ROOM_ME_KEY, KAIROS_KEY]) localStorage.removeItem(k);
      localStorage.setItem(KEY + "-signed-out", "1");
      emit();
    },
    async signOut() {
      localStorage.removeItem(KEY); // start fresh with sample data next time
      localStorage.setItem(KEY + "-signed-out", "1");
      emit();
    },
    async loadAll() {
      const db = load();
      const tables = {} as Record<TableName, { id: string }[]>;
      TABLES.forEach((t) => (tables[t] = structuredClone((db[t] ?? []) as { id: string }[])));
      return {
        profile: (db.profile as unknown as Profile) ?? null,
        tables,
      } as Awaited<ReturnType<Backend["loadAll"]>>;
    },
    async saveProfile(_uid, patch) {
      const db = load();
      db.profile = { ...(db.profile ?? {}), ...patch };
      save(db);
    },
    async write(_uid, ops) {
      const db = load();
      for (const op of ops) {
        const rows = (db[op.table] ??= []);
        if (op.kind === "set") {
          const i = rows.findIndex((r) => r.id === op.row.id);
          if (i >= 0) rows[i] = { ...op.row };
          else rows.push({ ...op.row });
        } else if (op.kind === "update") {
          const i = rows.findIndex((r) => r.id === op.id);
          if (i < 0) throw new Error("Not found");
          rows[i] = { ...rows[i], ...op.patch };
        } else {
          db[op.table] = rows.filter((r) => r.id !== op.id);
        }
      }
      save(db);
    },
    async shareCourse(course: SharedCourse) {
      const all = readJSON<Record<string, SharedCourse>>(SHARED_KEY, {});
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      all[code] = course;
      localStorage.setItem(SHARED_KEY, JSON.stringify(all));
      return code;
    },
    async getSharedCourse(code: string) {
      const all = readJSON<Record<string, SharedCourse>>(SHARED_KEY, {});
      return all[code.trim().toUpperCase()] ?? null;
    },
    // Demo data lives in this browser only, so there is nothing a phone could read.
    async saveWidgetFeed() {},
    async savePublicProfile(uid, profile, keep = []) {
      const all = readJSON<Record<string, PublicProfile>>(FRIENDS_KEY, {});
      const kept = Object.fromEntries(keep.filter((k) => all[uid] && k in all[uid]).map((k) => [k, all[uid][k]]));
      if (profile) all[uid] = { ...profile, ...kept };
      else delete all[uid];
      localStorage.setItem(FRIENDS_KEY, JSON.stringify(all));
    },
    async touchPublicProfile(uid: string, seen: number) {
      const all = readJSON<Record<string, PublicProfile>>(FRIENDS_KEY, {});
      if (!all[uid]) return;
      all[uid] = { ...all[uid], seen };
      localStorage.setItem(FRIENDS_KEY, JSON.stringify(all));
    },
    async createRoom(room: StudyRoom) {
      const all = readRooms();
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      all[code] = room;
      writeRooms(all);
      return code;
    },
    watchRoom(code, cb) {
      const emit = () => cb(readRooms()[code] ?? null);
      const onStorage = (e: StorageEvent) => e.key === ROOMS_KEY && emit();
      roomWatchers.add(emit);
      window.addEventListener("storage", onStorage);
      queueMicrotask(emit);
      return () => {
        roomWatchers.delete(emit);
        window.removeEventListener("storage", onStorage);
      };
    },
    async getRoom(code) {
      return readRooms()[code] ?? null;
    },
    async updateRoom(code, patch) {
      const all = readRooms();
      if (!all[code]) throw new Error("Room not found");
      all[code] = { ...all[code], ...patch };
      writeRooms(all);
    },
    async setRoomMember(code, uid, member) {
      const all = readRooms();
      const r = all[code];
      if (!r) throw new Error("Room not found");
      const members = { ...r.members };
      if (member) members[uid] = member;
      else delete members[uid];
      all[code] = { ...r, members };
      writeRooms(all);
    },
    async patchRoomMember(code, uid, patch) {
      const all = readRooms();
      const r = all[code];
      if (!r) throw new Error("Room not found");
      if (!r.members[uid]) return;
      all[code] = { ...r, members: { ...r.members, [uid]: { ...r.members[uid], ...patch } } };
      writeRooms(all);
    },
    async advanceRoom(code, expectedEndsAt, patch) {
      const all = readRooms();
      if (all[code]?.ends_at !== expectedEndsAt) return;
      all[code] = { ...all[code], ...patch };
      writeRooms(all);
    },
    async deleteRoom(code) {
      const all = readRooms();
      delete all[code];
      writeRooms(all);
    },
    watchRoomMe(_uid, cb) {
      const emit = () => cb(readJSON<RoomMe | null>(ROOM_ME_KEY, null));
      const onStorage = (e: StorageEvent) => e.key === ROOM_ME_KEY && emit();
      roomMeWatchers.add(emit);
      window.addEventListener("storage", onStorage);
      queueMicrotask(emit);
      return () => {
        roomMeWatchers.delete(emit);
        window.removeEventListener("storage", onStorage);
      };
    },
    async changeRoomMe(uid, change) {
      const next = change(readJSON<RoomMe | null>(ROOM_ME_KEY, null));
      if (next) await this.saveRoomMe(uid, next);
    },
    async saveRoomMe(_uid, me) {
      localStorage.setItem(ROOM_ME_KEY, JSON.stringify(me));
      roomMeWatchers.forEach((f) => f());
    },
    async getUsage(days) {
      return days.map((day, i) => ({
        day,
        r: { "open-changes": 640 - i * 40, friends: 410 + i * 25, room: 180, "open-profile": 46 },
        w: { "save-tasks": 120, "save-chapters": 64 + i * 6, online: 90, "room-here": 38, settings: 12 },
      }));
    },
    async getKairosTest(uid) {
      return readJSON<Record<string, KairosTester>>(KAIROS_KEY, {})[uid] ?? null;
    },
    async saveKairosTest(uid, email) {
      const all = readJSON<Record<string, KairosTester>>(KAIROS_KEY, {});
      if (email) all[uid] = { uid, email, at: Date.now(), status: "waiting", link: null, push: null };
      else delete all[uid];
      localStorage.setItem(KAIROS_KEY, JSON.stringify(all));
    },
    async listKairosTests() {
      return Object.values(readJSON<Record<string, KairosTester>>(KAIROS_KEY, {}));
    },
    async inviteKairos(uids, link) {
      const all = readJSON<Record<string, KairosTester>>(KAIROS_KEY, {});
      for (const uid of uids) all[uid] = { ...all[uid], status: "invited", link, push: "due" };
      localStorage.setItem(KAIROS_KEY, JSON.stringify(all));
    },
    async sendFriendRequest() {
      // The demo has no other people to tell.
    },
    async takeFriendRequests() {
      return [];
    },
    watchPublicProfiles(uids, cb) {
      const emit = () => this.getPublicProfiles(uids).then(cb);
      emit();
      const t = setInterval(emit, 2000);
      return () => clearInterval(t);
    },
    async getPublicProfiles(uids: string[]) {
      const all = {
        ...demoFriends(),
        ...readJSON<Record<string, PublicProfile>>(FRIENDS_KEY, {}),
      };
      return uids.map((u) => all[u]).filter(Boolean);
    },
  };
}
