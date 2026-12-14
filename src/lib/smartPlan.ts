import type { Chapter, Exam, Lesson, PlanBlock } from "./types";
import { addDays, studyItems, type PlanWhat } from "./plan";
import { parseISO } from "./dates";

/*
 * Smart auto-fill for the exam planner.
 *
 * 1. A short questionnaire gives the answers below.
 * 2. `makeCandidates` builds many random plans that follow those answers (each from its own seed).
 * 3. Every plan gets 8 scores between 0 and 1 (FEATURES), one per thing people care about. The total is
 *    those scores times a weight each. The best plans are shown; Reroll shows another good one.
 * 4. The weights learn. Using a plan after rerolling says "more of what this one has, less of the ones I
 *    skipped"; moving blocks around afterwards says the same about the edited plan. That is a tiny
 *    learning-to-rank model (a perceptron on 8 numbers). With ~20 users there are far too few plans for a
 *    neural network, and this one learns from the very first reroll, costs nothing and can explain itself.
 *    Your own weights live in your profile; a shared average across all users helps new people.
 */

export const FEATURES = ["slot", "mix", "even", "pace", "order", "spacing", "spare", "hard"] as const;
export type Feature = (typeof FEATURES)[number];
export type Feats = number[]; // same order as FEATURES

/** What each score means, for the "Why this plan" line. */
export const FEATURE_TEXT: Record<Feature, string> = {
  slot: "new chapters in your best part of the day",
  mix: "courses mixed the way you like",
  even: "an even load from day to day",
  pace: "the pace you picked",
  order: "chapters in the order you picked",
  spacing: "repeats nicely spaced out",
  spare: "catch-up spots spread over the weeks",
  hard: "hard courses started early",
};

export const DEFAULT_WEIGHTS: number[] = FEATURES.map(() => 1);
export const W_MIN = 0.2;
export const W_MAX = 3;

export interface PlanAnswers {
  /** Exam ids to plan. */
  exams: string[];
  start: "today" | "tomorrow" | "monday";
  /** Most blocks on one day. */
  perDay: number;
  /** Weekdays off (0 = Sunday). */
  rest: number[];
  /** Index of the part of the day you focus best in, or null for no difference. */
  focus: number | null;
  /** 0 one course at a time, 1 a bit of both, 2 mix every day. */
  mix: 0 | 1 | 2;
  /** 0 start strong, 1 steady, 2 build up. */
  pace: 0 | 1 | 2;
  /** Exams close together: study them side by side (true) or one after another. */
  parallel: boolean;
  /** How hard each course is, 1 to 5, by course id. */
  hard: Record<string, number>;
  order: "inorder" | "shuffle";
  /** Go over each chapter again later: 0, 1 or 2 times. */
  reps: 0 | 1 | 2;
  /** Days before each exam for reviewing the whole course. */
  reviewDays: 0 | 1 | 2 | 3;
  /** Catch-up spots: 0 none, 1 a few, 2 plenty. */
  spare: 0 | 1 | 2;
  /** Minutes in one block (only asked when chapters have time estimates). */
  blockMin: number | null;
  /** Replace blocks an earlier smart plan made (that you didn't tick off). */
  replace: boolean;
}

export interface PlanInput {
  answers: PlanAnswers;
  /** Exams to plan (already filtered to the chosen ones), with a course. */
  exams: Exam[];
  chapters: Chapter[];
  lessons: Lesson[];
  what: PlanWhat;
  /** Exam plan blocks that stay (with "replace", the old smart blocks are left out). */
  kept: PlanBlock[];
  slots: number;
  /** First day to plan. */
  from: string;
  /** Single dates off from Plan settings. */
  restDates: string[];
}

export type NewBlock = Omit<PlanBlock, "id" | "sort">;

/** One block of a plan, in the form the scores look at. Days count from the first day of the plan. */
export interface PB {
  day: number;
  slot: number;
  /** Index of the exam (and so the course) in the plan. */
  e: number;
  kind: "study" | "review" | "final";
  /** Chapter (or lesson) key, or "" for a whole-course review. */
  ch: string;
  /** Position of the chapter in its course. */
  ord: number;
  /** 0 = learning it, 1 = first repeat, 2 = second repeat. */
  rep: number;
}

/** Things about the days and exams that every score needs. */
export interface Ctx {
  slots: number;
  perDay: number;
  focus: number | null;
  mix: number;
  pace: number;
  order: PlanAnswers["order"];
  spare: number;
  /** Per exam: exam day, first study day and last study day (the review days come after it). */
  exams: { day: number; start: number; deadline: number; hard: number }[];
  /** Free spots per day (after blocks you keep), only for days you study. */
  cap: Map<number, number>;
}

export interface Candidate {
  seed: number;
  blocks: NewBlock[];
  pbs: PB[];
  feats: Feats;
  /** Blocks that didn't fit, per exam id. */
  notPlaced: Record<string, number>;
  placed: number;
  wanted: number;
  sig: string;
}

// ---------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------

/** A seeded random number generator (mulberry32), so a seed always gives the same plan. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dayDiff = (a: string, b: string) => Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0);

/** The first day of the plan for a "When do you start?" answer (never before the planner's first day). */
export function startDay(start: PlanAnswers["start"], today: string, planFrom?: string | null) {
  let d = today;
  if (start === "tomorrow") d = addDays(today, 1);
  if (start === "monday") {
    const wd = parseISO(today).getDay();
    d = addDays(today, ((8 - wd) % 7) || 7);
  }
  return planFrom && planFrom > d ? planFrom : d;
}

// ---------------------------------------------------------------------
// Context: which days and spots there are
// ---------------------------------------------------------------------

/** About how many blocks an exam needs (chapters, their parts and repeats), to size its window. */
function roughNeed(input: PlanInput, ex: Exam) {
  const { answers: a } = input;
  const hard = a.hard[ex.course_id ?? ""] ?? 3;
  const planned = new Set(input.kept.flatMap((b) => [b.chapter_id, b.lesson_id]).filter(Boolean));
  let n = 0;
  for (const it of studyItems(ex.course_id!, input.what, input.chapters, input.lessons)) {
    if (!it.need || planned.has(it.chapter_id ?? it.lesson_id)) continue;
    if (it.need === "review") n += 1;
    else {
      const est = it.chapter_id ? input.chapters.find((c) => c.id === it.chapter_id)?.est_ready : null;
      const parts = a.blockMin && est ? Math.min(4, Math.max(1, Math.ceil(est / a.blockMin))) : 1;
      n += parts + (a.reps > 0 ? Math.min(3, a.reps + (hard >= 4 ? 1 : 0)) : 0);
    }
  }
  return n;
}

export function buildCtx(input: PlanInput): Ctx {
  const { answers: a, exams, kept, slots, from, restDates } = input;
  const sorted = [...exams].sort((x, y) => x.date.localeCompare(y.date));
  const lastExam = sorted.length ? dayDiff(from, sorted[sorted.length - 1].date) : 0;
  const cap = new Map<number, number>();
  for (let d = 0; d < lastExam; d++) {
    const date = addDays(from, d);
    if (a.rest.includes(parseISO(date).getDay()) || restDates.includes(date)) continue;
    const used = new Set(kept.filter((b) => b.date === date).map((b) => Math.min(b.slot, slots - 1)));
    const free = Math.max(0, Math.min(slots - used.size, a.perDay - used.size));
    if (free > 0) cap.set(d, free);
  }
  const studyDays = [...cap.keys()];
  const ctxExams: Ctx["exams"] = [];
  const capBetween = (a0: number, b0: number) => studyDays.filter((d) => d >= a0 && d <= b0).reduce((s, d) => s + cap.get(d)!, 0);
  let prevExam = -1;
  for (const ex of sorted) {
    const day = dayDiff(from, ex.date);
    const inAll = studyDays.filter((d) => d < day);
    const reviewN = inAll.length >= 3 ? Math.min(a.reviewDays, inAll.length - 2) : 0;
    const deadline = reviewN > 0 ? inAll[inAll.length - reviewN] - 1 : day - 1;
    let start = a.parallel ? 0 : Math.max(0, prevExam + 1);
    // One exam at a time, but when the days after the previous exam are too few for this one, start earlier.
    const need = roughNeed(input, ex) * 1.25;
    while (start > 0 && capBetween(start, deadline) < need) start--;
    ctxExams.push({ day, start, deadline, hard: a.hard[ex.course_id ?? ""] ?? 3 });
    prevExam = day;
  }
  return {
    slots,
    perDay: a.perDay,
    focus: a.focus,
    mix: a.mix,
    pace: a.pace,
    order: a.order,
    spare: a.spare,
    exams: ctxExams,
    cap,
  };
}

// ---------------------------------------------------------------------
// Scores (features)
// ---------------------------------------------------------------------

/** The 8 scores of a plan, each 0 (bad) to 1 (good), for the answers in ctx. */
export function features(pbs: PB[], ctx: Ctx): Feats {
  const study = pbs.filter((b) => b.kind === "study");
  const byDay = new Map<number, PB[]>();
  for (const b of pbs) byDay.set(b.day, [...(byDay.get(b.day) ?? []), b]);

  // slot: new material in the part of the day you focus best. At most one block a day can be there.
  let slot = 1;
  if (ctx.focus !== null && study.length) {
    const studyDays = new Set(study.map((b) => b.day)).size;
    const inFocus = new Set(study.filter((b) => b.slot === ctx.focus).map((b) => b.day)).size;
    slot = clamp(inFocus / Math.max(1, studyDays));
  }

  // mix: how many different courses share a day, against what you asked for.
  const multi = [...byDay.values()].filter((l) => l.length >= 2);
  let mix = 1;
  if (multi.length && ctx.exams.length > 1) {
    const variety = mean(multi.map((l) => (new Set(l.map((b) => b.e)).size - 1) / (l.length - 1)));
    mix = 1 - Math.abs(variety - ctx.mix / 2);
  }

  // even: the same number of blocks on every study day (spread over the days you can study).
  let even = 1;
  const last = Math.max(0, ...pbs.map((b) => b.day));
  const loads = [...ctx.cap.keys()].filter((d) => d <= last).map((d) => byDay.get(d)?.length ?? 0);
  if (loads.length > 1) {
    const m = mean(loads);
    const sd = Math.sqrt(mean(loads.map((x) => (x - m) ** 2)));
    even = m > 0 ? 1 / (1 + sd / m) : 1;
  }

  // pace: where the bulk of the studying sits in each exam's window (early, middle or late).
  const target = [0.36, 0.5, 0.64][ctx.pace] ?? 0.5;
  const paceScores: number[] = [];
  const hardScores: number[] = [];
  const maxHard = Math.max(...ctx.exams.map((e) => e.hard));
  ctx.exams.forEach((ex, i) => {
    const mine = study.filter((b) => b.e === i);
    if (!mine.length) return;
    const span = Math.max(1, ex.deadline - ex.start);
    const t = mean(mine.map((b) => clamp((b.day - ex.start) / span)));
    paceScores.push(1 - Math.min(1, 2.5 * Math.abs(t - target)));
    // hard: the hardest courses get going early in their window.
    if (ex.hard >= 4 && ex.hard === maxHard) {
      const first = Math.min(...mine.map((b) => b.day));
      hardScores.push(1 - clamp((first - ex.start) / span) * 1.5);
    }
  });
  const pace = paceScores.length ? mean(paceScores) : 1;
  const hard = hardScores.length ? clamp(mean(hardScores)) : 1;

  // order: chapters of a course come in order (or nicely shuffled, if you asked for that).
  let order = 1;
  const pairs: number[] = [];
  ctx.exams.forEach((_, i) => {
    const mine = study
      .filter((b) => b.e === i && b.rep === 0)
      .sort((x, y) => x.day - y.day || x.slot - y.slot);
    for (let k = 1; k < mine.length; k++) if (mine[k].ch !== mine[k - 1].ch) pairs.push(mine[k].ord > mine[k - 1].ord ? 1 : 0);
  });
  if (pairs.length) {
    const inOrder = mean(pairs);
    order = ctx.order === "inorder" ? inOrder : 1 - Math.abs(inOrder - 0.55) * 2;
  }

  // spacing: a repeat comes about 2 days after learning it, a second repeat about 5 days after that.
  const firstDay = new Map<string, number>();
  for (const b of pbs) if (b.ch && b.kind === "study") firstDay.set(b.ch, Math.min(firstDay.get(b.ch) ?? 1e9, b.day));
  const sp: number[] = [];
  for (const b of pbs) {
    if (b.kind !== "review" || b.rep < 1) continue;
    const start = firstDay.get(b.ch);
    if (start === undefined) continue;
    const ideal = b.rep === 1 ? 2 : 7;
    const gap = Math.max(0.5, b.day - start);
    sp.push(Math.min(gap / ideal, ideal / gap));
  }
  const spacing = sp.length ? mean(sp) : 1;

  // spare: some free spots in every week (a few) or every few days (plenty).
  let spare = 1;
  if (ctx.spare > 0) {
    const chunk = ctx.spare === 1 ? 7 : 3;
    const free = new Map<number, number>();
    for (const [d, c] of ctx.cap) {
      if (d > last) continue;
      const k = Math.floor(d / chunk);
      free.set(k, (free.get(k) ?? 0) + Math.max(0, c - (byDay.get(d)?.length ?? 0)));
    }
    spare = free.size ? mean([...free.values()].map((f) => (f > 0 ? 1 : 0))) : 1;
  }

  return [slot, mix, even, pace, order, spacing, spare, hard];
}

export const scoreOf = (f: Feats, w: number[]) => f.reduce((s, x, i) => s + x * (w[i] ?? 1), 0);

// ---------------------------------------------------------------------
// Building one plan
// ---------------------------------------------------------------------

interface Unit {
  key: string;
  e: number;
  ref: { chapter_id: string | null; lesson_id: string | null };
  kind: "study" | "review";
  ch: string;
  ord: number;
  rep: number;
  /** Must come after this unit, at least `gap` days later (0: later the same day is fine). */
  after: string | null;
  gap: number;
  est: number | null;
}

function unitsFor(input: PlanInput, ctx: Ctx, exams: Exam[]): Unit[][] {
  const { answers: a, chapters, lessons, what, kept } = input;
  const planned = new Set(kept.flatMap((b) => [b.chapter_id, b.lesson_id]).filter(Boolean));
  return exams.map((ex, e) => {
    const out: Unit[] = [];
    const items = studyItems(ex.course_id!, what, chapters, lessons).filter(
      (it) => it.need && !planned.has(it.chapter_id ?? it.lesson_id),
    );
    const hard = ctx.exams[e].hard;
    items.forEach((it, ord) => {
      const ch = (it.chapter_id ?? it.lesson_id)!;
      const ref = { chapter_id: it.chapter_id, lesson_id: it.lesson_id };
      if (it.need === "review") {
        out.push({ key: ch + ":r", e, ref, kind: "review", ch, ord, rep: 0, after: null, gap: 0, est: null });
        return;
      }
      const c = it.chapter_id ? chapters.find((x) => x.id === it.chapter_id) : null;
      const est = c?.est_ready ?? null;
      const parts = a.blockMin && est ? Math.min(4, Math.max(1, Math.ceil(est / a.blockMin))) : 1;
      let prev: string | null = null;
      for (let p = 0; p < parts; p++) {
        const key = `${ch}:s${p}`;
        out.push({
          key,
          e,
          ref,
          kind: "study",
          ch,
          ord,
          rep: 0,
          after: prev,
          gap: 0,
          est: est ? Math.round(est / parts) : null,
        });
        prev = key;
      }
      // Hard courses get one repeat more (when you asked for repeats at all).
      const reps = a.reps > 0 ? Math.min(3, a.reps + (hard >= 4 ? 1 : 0)) : 0;
      for (let r = 1; r <= reps; r++) {
        const key = `${ch}:r${r}`;
        out.push({ key, e, ref, kind: "review", ch, ord, rep: r, after: prev, gap: r === 1 ? 1 : 3, est: null });
        prev = key;
      }
    });
    return out;
  });
}

/** One random plan. `seed` decides every random choice, so the same seed gives the same plan. */
export function buildPlan(input: PlanInput, ctx: Ctx, seed: number, planId: string): Candidate {
  const rand = rng(seed);
  const { from, slots } = input;
  const exams = [...input.exams].sort((x, y) => x.date.localeCompare(y.date));
  const units = unitsFor(input, ctx, exams);
  const taken = new Set(input.kept.map((b) => `${dayDiff(from, b.date)}|${Math.min(b.slot, slots - 1)}`));
  const dayCount = new Map<number, number>();
  const blocks: NewBlock[] = [];
  const pbs: PB[] = [];
  // How this candidate behaves: how random, how eager to fill spots.
  const temp = 0.25 + rand() * 1.1;
  const eager = 0.85 + rand() * 0.4;
  const studyDays = [...ctx.cap.keys()].sort((x, y) => x - y);

  const freeSlots = (d: number) => {
    const left = (ctx.cap.get(d) ?? 0) - (dayCount.get(d) ?? 0);
    if (left <= 0) return [];
    return Array.from({ length: slots }, (_, s) => s).filter((s) => !taken.has(`${d}|${s}`));
  };
  const put = (d: number, s: number, pb: Omit<PB, "day" | "slot">, nb: Omit<NewBlock, "date" | "slot" | "done">) => {
    taken.add(`${d}|${s}`);
    dayCount.set(d, (dayCount.get(d) ?? 0) + 1);
    const date = addDays(from, d);
    blocks.push({ ...nb, date, slot: s, done: false, auto: planId, auto_at: `${date}|${s}` });
    pbs.push({ ...pb, day: d, slot: s });
  };

  // 1. Review days right before each exam: the whole course.
  ctx.exams.forEach((ex, e) => {
    const course_id = exams[e].course_id;
    for (const d of studyDays) {
      if (d <= ex.deadline || d >= ex.day) continue;
      for (const s of freeSlots(d)) {
        if ((dayCount.get(d) ?? 0) >= (ctx.cap.get(d) ?? 0)) break;
        put(d, s, { e, kind: "final", ch: "", ord: 0, rep: 0 }, { course_id, chapter_id: null, kind: "review" });
      }
    }
  });

  // 2. Every other spot, day by day: pick a chapter (or leave the spot free).
  const placedAt = new Map<string, number>();
  const left = units.map((u) => [...u]);
  const wanted = units.reduce((a, u) => a + u.length, 0);
  const lastDeadline = Math.max(...ctx.exams.map((x) => x.deadline), 0);
  // Free spots from day d up to an exam's deadline, so we know how much room each exam still has.
  const spotsBetween = (d: number, to: number) =>
    studyDays.filter((x) => x >= d && x <= to).reduce((a, x) => a + Math.max(0, (ctx.cap.get(x) ?? 0) - (dayCount.get(x) ?? 0)), 0);
  const paceCurve = (t: number) => (ctx.pace === 0 ? 1.45 - 0.9 * t : ctx.pace === 2 ? 0.55 + 0.9 * t : 1);
  const spareCut = [1.1, 0.95, 0.8][ctx.spare] ?? 1;

  for (const d of studyDays) {
    if (d > lastDeadline) break;
    let slotsToday = freeSlots(d);
    // Hard new material goes first into your best part of the day.
    if (ctx.focus !== null && slotsToday.includes(ctx.focus)) slotsToday = [ctx.focus, ...slotsToday.filter((s) => s !== ctx.focus)];
    // How many blocks today: each exam's work left spread over its days left, shaped by the pace you picked.
    const t = clamp(d / Math.max(1, lastDeadline));
    let want = 0;
    let forced = 0;
    ctx.exams.forEach((ex, e) => {
      if (d < ex.start || d > ex.deadline || !left[e].length) return;
      const daysLeft = studyDays.filter((x) => x >= d && x <= ex.deadline).length;
      want += left[e].length / Math.max(1, daysLeft);
      if (left[e].length >= spotsBetween(d, ex.deadline) * 0.92) forced = Math.max(forced, Math.ceil(left[e].length / Math.max(1, daysLeft)));
    });
    want *= eager * paceCurve(t) * spareCut;
    let n = Math.max(forced, Math.floor(want + rand()));
    const today: number[] = [];
    for (const s of slotsToday) {
      if (n <= 0 || (dayCount.get(d) ?? 0) >= (ctx.cap.get(d) ?? 0)) break;
      const pressure = ctx.exams.map((ex, e) =>
        d < ex.start || d > ex.deadline || !left[e].length ? 0 : left[e].length / Math.max(1, spotsBetween(d, ex.deadline)),
      );
      if (Math.max(...pressure) <= 0) break;
      n--;

      let best: { u: Unit; e: number; score: number } | null = null;
      for (let e = 0; e < left.length; e++) {
        if (pressure[e] <= 0) continue;
        const firstStudy = left[e].find((u) => u.kind === "study" && u.rep === 0)?.ord;
        for (const u of left[e]) {
          if (u.after) {
            const at = placedAt.get(u.after);
            if (at === undefined || d - at < u.gap) continue;
          }
          let sc = pressure[e] * 3;
          const prevToday = today.length ? pbs[pbs.length - 1] : null;
          if (prevToday && prevToday.day === d) {
            const same = prevToday.e === e;
            sc += same ? [1.2, 0.2, -1.2][ctx.mix] : [-1.2, 0.2, 1.2][ctx.mix];
          }
          if (u.kind === "study" && s === ctx.focus) sc += (ctx.exams[e].hard / 5) * 1.2;
          if (u.kind === "study" && ctx.order === "inorder" && u.rep === 0) sc += u.ord === firstStudy ? 1.2 : -0.6;
          if (u.kind === "study") sc += (ctx.exams[e].hard - 3) * 0.25;
          // Repeats about 2 days (then about a week) after learning; earlier than the minimum is ruled out above.
          if (u.rep > 0 && u.after) {
            const ideal = u.rep === 1 ? 2 : 7;
            const late = d - placedAt.get(u.after)! - ideal;
            sc += late >= 0 ? 1.5 + Math.min(1.5, late * 0.4) : -0.5;
          }
          // Continue a chapter that's split over several blocks.
          if (u.after && u.gap === 0) sc += 0.8;
          // Gumbel noise: the random part that makes Reroll give another plan.
          sc += -Math.log(-Math.log(rand() + 1e-9) + 1e-9) * temp;
          if (!best || sc > best.score) best = { u, e, score: sc };
        }
      }
      if (!best) continue;
      const { u, e } = best;
      left[e] = left[e].filter((x) => x !== u);
      placedAt.set(u.key, d);
      today.push(e);
      put(
        d,
        s,
        { e, kind: u.kind, ch: u.ch, ord: u.ord, rep: u.rep },
        {
          course_id: exams[e].course_id,
          chapter_id: u.ref.chapter_id,
          lesson_id: u.ref.lesson_id,
          kind: u.kind,
          ...(u.est ? { est: u.est } : {}),
        },
      );
    }
  }

  // 3. Anything left: a free spot anywhere before its exam's review days (repeats may come a bit sooner).
  left.forEach((list, e) => {
    const ex = ctx.exams[e];
    for (const u of [...list]) {
      const after = u.after ? placedAt.get(u.after) : 0;
      if (after === undefined) continue;
      // Without anything before it, take the latest free spot (could be before this exam's own window).
      const order = u.after ? studyDays : [...studyDays].reverse();
      for (const d of order) {
        if (d < after + (u.after ? Math.min(u.gap, 1) : 0) || d > ex.deadline) continue;
        const s = freeSlots(d)[0];
        if (s === undefined) continue;
        left[e] = left[e].filter((x) => x !== u);
        placedAt.set(u.key, d);
        put(
          d,
          s,
          { e, kind: u.kind, ch: u.ch, ord: u.ord, rep: u.rep },
          {
            course_id: exams[e].course_id,
            chapter_id: u.ref.chapter_id,
            lesson_id: u.ref.lesson_id,
            kind: u.kind,
            ...(u.est ? { est: u.est } : {}),
          },
        );
        break;
      }
    }
  });

  const notPlaced: Record<string, number> = {};
  left.forEach((l, e) => l.length && (notPlaced[exams[e].id] = l.length));
  const placed = wanted - left.reduce((a, l) => a + l.length, 0);
  const sig = pbs
    .filter((b) => b.kind !== "final")
    .map((b) => `${b.day}.${b.slot}.${b.ch}`)
    .sort()
    .join(",");
  return { seed, blocks, pbs, feats: features(pbs, ctx), notPlaced, placed, wanted, sig };
}

/** Many random plans, best first by the weights. */
export function makeCandidates(input: PlanInput, w: number[], baseSeed: number, n = 36) {
  const ctx = buildCtx(input);
  const planId = `p${baseSeed.toString(36)}`;
  const out: { c: Candidate; score: number }[] = [];
  for (let k = 0; k < n; k++) {
    const c = buildPlan(input, ctx, baseSeed * 977 + k * 7919 + 1, planId);
    // Fitting everything in matters more than any taste.
    const complete = c.wanted ? c.placed / c.wanted : 1;
    out.push({ c, score: scoreOf(c.feats, w) + complete * 8 });
  }
  out.sort((a, b) => b.score - a.score);
  return { ctx, list: out };
}

/**
 * Picks one of the best plans you haven't seen yet. Not always the very best: a little luck
 * (softmax over the top few) keeps rerolls fresh.
 */
export function pickPlan(list: { c: Candidate; score: number }[], seen: Set<string>, seed: number) {
  const fresh = list.filter((x) => !seen.has(x.c.sig));
  const pool = (fresh.length ? fresh : list).slice(0, 6);
  if (!pool.length) return null;
  const top = pool[0].score;
  const ws = pool.map((x) => Math.exp((x.score - top) / 0.25));
  const sum = ws.reduce((a, x) => a + x, 0);
  let r = rng(seed ^ 0x9e3779b9)() * sum;
  for (let i = 0; i < pool.length; i++) {
    r -= ws[i];
    if (r <= 0) return pool[i].c;
  }
  return pool[0].c;
}

// ---------------------------------------------------------------------
// Learning
// ---------------------------------------------------------------------

/** Keeps weights in range and their average at 1 (only how they compare matters). */
export function normalize(w: number[]): number[] {
  const c = FEATURES.map((_, i) => clamp(Number.isFinite(w[i]) ? w[i] : 1, W_MIN, W_MAX));
  const m = mean(c) || 1;
  return c.map((x) => Math.round(clamp(x / m, W_MIN, W_MAX) * 1000) / 1000);
}

/** The preference signal: what the plan you kept has more of than the ones you skipped. */
export function prefDelta(chosen: Feats, rejected: Feats[]): number[] {
  if (!rejected.length) return FEATURES.map(() => 0);
  return FEATURES.map((_, i) => chosen[i] - mean(rejected.map((r) => r[i])));
}

/** One learning step (a perceptron update on the weights). */
export function learn(w: number[], delta: number[], rate: number) {
  return normalize(w.map((x, i) => x + rate * (delta[i] ?? 0)));
}

/** Your weights and everyone's, mixed: the more plans you made, the more yours count. */
export function blendWeights(mine: { w: number[]; n: number } | null | undefined, global: { w: number[]; n: number } | null) {
  const g = global && global.n > 0 ? normalize(global.w) : DEFAULT_WEIGHTS;
  if (!mine?.n) return g;
  const share = Math.min(0.75, mine.n / (mine.n + 3));
  return normalize(FEATURES.map((_, i) => share * (mine.w[i] ?? 1) + (1 - share) * g[i]));
}

/** Rebuilds the plan form of blocks a smart plan made (after you moved some), to score your edits. */
export function blocksToPBs(blocks: PlanBlock[], input: PlanInput): PB[] {
  const exams = [...input.exams].sort((x, y) => x.date.localeCompare(y.date));
  const order = new Map<string, number>();
  exams.forEach((ex) =>
    studyItems(ex.course_id!, input.what, input.chapters, input.lessons).forEach((it, i) =>
      order.set((it.chapter_id ?? it.lesson_id)!, i),
    ),
  );
  const sorted = [...blocks].sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  const studied = new Set<string>();
  const reps = new Map<string, number>();
  const out: PB[] = [];
  for (const b of sorted) {
    const e = exams.findIndex((x) => x.course_id === b.course_id);
    if (e < 0) continue;
    const ch = b.chapter_id ?? b.lesson_id ?? "";
    const day = dayDiff(input.from, b.date);
    if (!ch) {
      out.push({ day, slot: b.slot, e, kind: "final", ch: "", ord: 0, rep: 0 });
      continue;
    }
    let rep = 0;
    if (b.kind === "review") {
      if (studied.has(ch)) {
        rep = (reps.get(ch) ?? 0) + 1;
        reps.set(ch, rep);
      }
    } else studied.add(ch);
    out.push({ day, slot: b.slot, e, kind: b.kind === "review" ? "review" : "study", ch, ord: order.get(ch) ?? 0, rep });
  }
  return out;
}

/** "Why this plan": the 2 scores where this plan does best, weighted by what you care about. */
export function whyText(f: Feats, w: number[]) {
  const ranked = FEATURES.map((k, i) => ({ k, v: f[i] * w[i], raw: f[i] }))
    .filter((x) => x.raw >= 0.7)
    .sort((a, b) => b.v - a.v)
    .slice(0, 2);
  return ranked.map((x) => FEATURE_TEXT[x.k]);
}

// ---------------------------------------------------------------------
// The anonymous copy that helps everyone's planner
// ---------------------------------------------------------------------

/** A plan without names, ids or dates: courses become numbers, days count from the start. */
export interface PlanSample {
  v: 1;
  kind: "use" | "edit";
  /** Answers, with courses as numbers instead of ids. */
  answers: Omit<PlanAnswers, "exams" | "hard"> & { hard: number[]; exams: number };
  shape: { slots: number; days: number; examDays: number[] };
  /** "day.slot.course.kind.chapter.repeat" (kind 0 study, 1 review, 2 whole course). Firestore can't nest lists. */
  blocks: string[];
  feats: number[];
  /** Scores of the plans you rerolled past, comma separated. */
  rejected: string[];
  rerolls: number;
  month: string;
}

export function anonymize(
  kind: PlanSample["kind"],
  answers: PlanAnswers,
  input: PlanInput,
  ctx: Ctx,
  pbs: PB[],
  feats: Feats,
  rejected: Feats[],
  month: string,
): PlanSample {
  const exams = [...input.exams].sort((x, y) => x.date.localeCompare(y.date));
  const { exams: _ids, hard: _hard, ...rest } = answers;
  void _ids;
  void _hard;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  return {
    v: 1,
    kind,
    answers: { ...rest, exams: exams.length, hard: exams.map((e) => answers.hard[e.course_id ?? ""] ?? 3) },
    shape: { slots: ctx.slots, days: Math.max(0, ...ctx.exams.map((x) => x.day)), examDays: ctx.exams.map((x) => x.day) },
    blocks: pbs
      .slice(0, 400)
      .map((b) => [b.day, b.slot, b.e, b.kind === "study" ? 0 : b.kind === "review" ? 1 : 2, b.ord, b.rep].join(".")),
    feats: feats.map(r3),
    rejected: rejected.slice(0, 10).map((f) => f.map(r3).join(",")),
    rerolls: rejected.length,
    month,
  };
}

/** The shared weights after one more plan: a small step toward what this person preferred. */
export function nextModel(prev: { w: number[]; n: number } | null, delta: number[]) {
  const w = prev?.w?.length === FEATURES.length ? prev.w : DEFAULT_WEIGHTS;
  return { w: learn(w, delta, 0.3), n: (prev?.n ?? 0) + 1, updated_at: new Date().toISOString().slice(0, 10) };
}
