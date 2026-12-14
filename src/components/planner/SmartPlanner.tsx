"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Dices, RotateCcw, Sparkles } from "lucide-react";
import { useData } from "@/lib/data";
import { getBackend } from "@/lib/backend";
import { todayISO } from "@/lib/dates";
import { tagFg } from "@/lib/constants";
import { addDays, isRestDay, restWeekdays, slotsFor } from "@/lib/plan";
import {
  anonymize,
  blendWeights,
  blocksToPBs,
  buildCtx,
  DEFAULT_WEIGHTS,
  features,
  learn,
  makeCandidates,
  pickPlan,
  prefDelta,
  startDay,
  whyText,
  type Candidate,
  type Feats,
  type PlanAnswers,
  type PlanInput,
} from "@/lib/smartPlan";
import type { Exam, PlanBlock, Profile } from "@/lib/types";
import { Modal } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { isWeekBlock } from "./PlanGrid";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const WD = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const HARD = ["Easy", "Okay", "Medium", "Hard", "Very hard"];
const longDate = (iso: string) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Plans already learned from in this tab (the profile save comes a moment later). */
const learnedIds = new Set<string>();

/** Learning from edits: how much one edited plan moves your own weights. Rerolls move them by 0.6. */
const EDIT_RATE = 1;
const PICK_RATE = 0.6;

function defaults(profile: Profile | null, exams: Exam[], slots: number): PlanAnswers {
  return {
    exams: exams.map((e) => e.id),
    start: "today",
    perDay: slots,
    rest: restWeekdays(profile),
    focus: null,
    mix: 1,
    pace: 1,
    parallel: false,
    hard: {},
    order: "inorder",
    reps: 1,
    reviewDays: profile?.plan_review_day === false ? 0 : 1,
    spare: 1,
    blockMin: null,
    replace: true,
  };
}

/** Everything the plan builder needs, from the app's data and the answers. */
function useInput(answers: PlanAnswers) {
  const { exams, chapters, lessons, blocks, profile, today } = useData();
  const slots = slotsFor(profile).length;
  return useMemo<PlanInput>(() => {
    const chosen = exams.filter((e) => answers.exams.includes(e.id) && e.course_id && e.date > (today || todayISO()));
    const from = startDay(answers.start, today || todayISO(), profile?.plan_from);
    const examBlocks = blocks.filter((b) => !isWeekBlock(b));
    const kept = examBlocks.filter((b) => !(answers.replace && b.auto && !b.done));
    return {
      answers,
      exams: chosen,
      chapters: [...chapters].sort((a, b) => a.sort - b.sort),
      lessons: [...lessons].sort((a, b) => a.sort - b.sort),
      what: profile?.plan_what ?? "chapters",
      kept,
      slots,
      from,
      restDates: profile?.plan_rest_dates ?? [],
    };
  }, [answers, exams, chapters, lessons, blocks, profile, today, slots]);
}

/**
 * Learns from what you changed in the last smart plan you used: moved blocks show what you'd rather have.
 * Runs when you open the smart planner again. Returns the profile patch, or null when nothing changed.
 */
function learnFromEdits(
  profile: Profile | null,
  blocks: PlanBlock[],
  data: Pick<PlanInput, "chapters" | "lessons" | "what" | "slots" | "restDates">,
  exams: Exam[],
): { patch: Partial<Profile>; delta: number[]; sample: ReturnType<typeof anonymize> } | null {
  const last = profile?.planner_last;
  const answers = profile?.planner_answers;
  if (!last || last.learned || !answers || learnedIds.has(last.id)) return null;
  const mine = blocks.filter((b) => b.auto === last.id);
  const moved = mine.filter((b) => b.auto_at && b.auto_at !== `${b.date}|${b.slot}`).length;
  const gone = Math.max(0, (last.count ?? mine.length) - mine.length);
  if (moved + gone === 0) return null;
  learnedIds.add(last.id);
  const input: PlanInput = {
    ...data,
    answers,
    exams: exams.filter((e) => last.exams.includes(e.id) && e.course_id),
    kept: blocks.filter((b) => !isWeekBlock(b) && b.auto !== last.id),
    from: last.from,
  };
  if (!input.exams.length) return null;
  const ctx = buildCtx(input);
  const pbs = blocksToPBs(mine, input);
  const edited = features(pbs, ctx);
  const delta = prefDelta(edited, [last.feats]);
  const cur = profile?.planner_learn;
  return {
    patch: {
      planner_learn: { w: learn(cur?.w ?? DEFAULT_WEIGHTS, delta, EDIT_RATE), n: (cur?.n ?? 0) + 1 },
      planner_last: { ...last, learned: true },
    },
    delta,
    sample: anonymize("edit", answers, input, ctx, pbs, edited, [last.feats], todayISO().slice(0, 7)),
  };
}

// ---------------------------------------------------------------------
// Small building blocks for the questions
// ---------------------------------------------------------------------

function Choice({
  on,
  onClick,
  title,
  sub,
  art,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  sub?: string;
  art?: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex w-full items-center gap-3 rounded-lg border-2 px-3 py-2.5 text-left transition-colors hover:bg-hover ${
        on ? "border-accent bg-hover" : "border-line"
      }`}
    >
      {art && <span className="flex h-9 w-14 shrink-0 items-end justify-center gap-0.5">{art}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      {on && <Check size={16} className="shrink-0 text-accent" />}
    </button>
  );
}

/** Tiny bar charts that show what an answer means. */
function Bars({ h, colors }: { h: number[]; colors?: string[] }) {
  return (
    <>
      {h.map((x, i) => (
        <span
          key={i}
          className="w-2 rounded-sm"
          style={{ height: `${Math.max(12, x * 100)}%`, background: colors?.[i] ?? "var(--accent)", opacity: 0.85 }}
        />
      ))}
    </>
  );
}
const C1 = "var(--tag-blue-fg)";
const C2 = "var(--tag-orange-fg)";
const C3 = "var(--tag-green-fg)";

interface Question {
  id: string;
  title: string;
  sub?: string;
  /** Needs a Next button (several taps); otherwise one tap moves on. */
  multi?: boolean;
  body: (a: PlanAnswers, set: (p: Partial<PlanAnswers>, next?: boolean) => void) => React.ReactNode;
}

// ---------------------------------------------------------------------
// The smart planner
// ---------------------------------------------------------------------

export function SmartPlanner({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const { exams, courses, chapters, lessons, blocks, profile, setProfile, insert, remove, today } = useData();
  const slotNames = slotsFor(profile);
  const upcoming = useMemo(
    () =>
      exams
        .filter((e) => e.course_id && e.date > (today || todayISO()))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [exams, today],
  );
  const saved = profile?.planner_answers;
  const [answers, setAnswers] = useState<PlanAnswers>(() => {
    const d = defaults(profile, upcoming, slotNames.length);
    if (!saved) return d;
    return {
      ...d,
      ...saved,
      exams: d.exams,
      hard: { ...saved.hard },
      perDay: Math.min(saved.perDay, slotNames.length),
      focus: saved.focus !== null && saved.focus < slotNames.length ? saved.focus : null,
    };
  });
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"ask" | "plan">("ask");
  const [global, setGlobal] = useState<{ w: number[]; n: number } | null>(null);
  const [seedBase, setSeedBase] = useState(() => Math.floor(Math.random() * 1e6));
  /** Plans you rerolled past (this time), and the weights frozen when the plan view opened. */
  const [skipped, setSkipped] = useState<Candidate[]>([]);
  const [frozenW, setFrozenW] = useState<number[] | null>(null);
  const share = profile?.planner_share !== false;
  const input = useInput(answers);

  // The shared weights, and learning from how you changed your last smart plan.
  useEffect(() => {
    getBackend()
      .getPlannerModel()
      .then(setGlobal)
      .catch(() => {});
    const res = learnFromEdits(
      profile,
      blocks,
      { chapters, lessons, what: profile?.plan_what ?? "chapters", slots: slotNames.length, restDates: profile?.plan_rest_dates ?? [] },
      exams,
    );
    if (res) {
      setProfile(res.patch);
      if (profile?.planner_share !== false) getBackend().contributePlanner(res.sample, res.delta).catch(() => {});
    }
    // Only when the planner opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weights = blendWeights(profile?.planner_learn, global);

  const set = (p: Partial<PlanAnswers>, next = false) => {
    setAnswers((a) => ({ ...a, ...p }));
    if (next) setTimeout(() => go(1), 140);
  };

  const chosenCourses = upcoming
    .filter((e) => answers.exams.includes(e.id))
    .map((e) => courses.find((c) => c.id === e.course_id))
    .filter((c, i, l): c is NonNullable<typeof c> => !!c && l.indexOf(c) === i);
  const hasEstimates = chapters.some((c) => chosenCourses.some((k) => k.id === c.course_id) && (c.est_ready ?? 0) > 0);
  const hasAuto = blocks.some((b) => !isWeekBlock(b) && b.auto && !b.done);
  const nChosen = answers.exams.filter((id) => upcoming.some((e) => e.id === id)).length;

  const questions: Question[] = [
    {
      id: "exams",
      title: "Which exams should I plan?",
      multi: true,
      body: (a, s) => (
        <div className="flex flex-wrap gap-2">
          {upcoming.map((e) => {
            const c = courses.find((x) => x.id === e.course_id);
            const on = a.exams.includes(e.id);
            return (
              <button
                key={e.id}
                onClick={() => s({ exams: on ? a.exams.filter((x) => x !== e.id) : [...a.exams, e.id] })}
                aria-pressed={on}
                className={`flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm ${on ? "border-accent bg-hover" : "border-line text-muted"}`}
              >
                {c && <Icon value={c.icon} size={14} />}
                <span className="font-medium">{e.title || c?.name || "Exam"}</span>
                <span className="text-xs text-muted">{longDate(e.date)}</span>
                {on && <Check size={13} className="text-accent" />}
              </button>
            );
          })}
        </div>
      ),
    },
    {
      id: "start",
      title: "When do you want to start?",
      body: (a, s) => (
        <div className="grid gap-2">
          <Choice on={a.start === "today"} onClick={() => s({ start: "today" }, true)} title="Today" sub="Let's go" />
          <Choice on={a.start === "tomorrow"} onClick={() => s({ start: "tomorrow" }, true)} title="Tomorrow" />
          <Choice on={a.start === "monday"} onClick={() => s({ start: "monday" }, true)} title="Next Monday" sub="A fresh week" />
        </div>
      ),
    },
    {
      id: "perDay",
      title: "How many study blocks on a normal day?",
      sub: `Your day has ${slotNames.length} ${slotNames.length === 1 ? "part" : "parts"}: ${slotNames.join(", ")}.`,
      body: (a, s) => (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {slotNames.map((_, i) => {
            const n = i + 1;
            const label = n === slotNames.length ? "All in" : n === 1 ? "Light" : n === 2 ? "Solid" : "Lots";
            return (
              <button
                key={n}
                onClick={() => s({ perDay: n }, true)}
                aria-pressed={a.perDay === n}
                className={`flex flex-col items-center rounded-lg border-2 py-3 hover:bg-hover ${a.perDay === n ? "border-accent bg-hover" : "border-line"}`}
              >
                <span className="text-2xl font-bold tabular-nums">{n}</span>
                <span className="text-xs text-muted">{label}</span>
              </button>
            );
          })}
        </div>
      ),
    },
    {
      id: "rest",
      title: "Any days off?",
      sub: "Tap the days you don't study. They start as your rest days from Plan settings.",
      multi: true,
      body: (a, s) => (
        <div className="flex gap-1.5">
          {WEEKDAYS.map((wd) => {
            const on = a.rest.includes(wd);
            return (
              <button
                key={wd}
                onClick={() => s({ rest: on ? a.rest.filter((x) => x !== wd) : [...a.rest, wd] })}
                aria-pressed={on}
                className={`h-12 flex-1 rounded-lg border-2 text-sm ${on ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
              >
                {WD[wd]}
                <span className="block text-[10px] font-normal">{on ? "off" : ""}</span>
              </button>
            );
          })}
        </div>
      ),
    },
    ...(slotNames.length > 1
      ? [
          {
            id: "focus",
            title: "When does your brain work best?",
            sub: "New chapters go there first.",
            body: (a: PlanAnswers, s: (p: Partial<PlanAnswers>, n?: boolean) => void) => (
              <div className="grid gap-2">
                {slotNames.map((name, i) => (
                  <Choice key={i} on={a.focus === i} onClick={() => s({ focus: i }, true)} title={name} />
                ))}
                <Choice on={a.focus === null} onClick={() => s({ focus: null }, true)} title="No difference" />
              </div>
            ),
          },
        ]
      : []),
    {
      id: "hard",
      title: "How hard is each course for you?",
      sub: "Hard courses start earlier and get an extra repeat.",
      multi: true,
      body: (a, s) => (
        <div className="grid gap-3">
          {chosenCourses.map((c) => {
            const v = a.hard[c.id] ?? 3;
            return (
              <div key={c.id}>
                <div className="mb-1 flex items-center gap-1.5 text-sm font-medium">
                  <Icon value={c.icon} size={14} /> {c.name}
                  <span className="ml-auto text-xs font-normal text-muted">{HARD[v - 1]}</span>
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => s({ hard: { ...a.hard, [c.id]: n } })}
                      title={HARD[n - 1]}
                      aria-pressed={v === n}
                      className="h-7 flex-1 rounded-md border border-line"
                      style={n <= v ? { background: tagFg(c.color), borderColor: tagFg(c.color), opacity: 0.35 + n * 0.13 } : undefined}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ),
    },
    ...(nChosen > 1
      ? [
          {
            id: "parallel",
            title: "Exams close together. How do you study for them?",
            body: (a: PlanAnswers, s: (p: Partial<PlanAnswers>, n?: boolean) => void) => (
              <div className="grid gap-2">
                <Choice
                  on={!a.parallel}
                  onClick={() => s({ parallel: false }, true)}
                  title="One exam at a time"
                  sub="Finish one, then start the next"
                  art={<Bars h={[0.8, 0.8, 0.8, 0.8, 0.8]} colors={[C1, C1, C2, C2, C3]} />}
                />
                <Choice
                  on={a.parallel}
                  onClick={() => s({ parallel: true }, true)}
                  title="Side by side"
                  sub="Work on all of them from the start"
                  art={<Bars h={[0.8, 0.8, 0.8, 0.8, 0.8]} colors={[C1, C2, C3, C1, C2]} />}
                />
              </div>
            ),
          },
          {
            id: "mix",
            title: "On one day, do you like to switch courses?",
            body: (a: PlanAnswers, s: (p: Partial<PlanAnswers>, n?: boolean) => void) => (
              <div className="grid gap-2">
                <Choice on={a.mix === 0} onClick={() => s({ mix: 0 }, true)} title="One course a day" sub="Stay in the flow" art={<Bars h={[0.9, 0.9, 0.9]} colors={[C1, C1, C1]} />} />
                <Choice on={a.mix === 1} onClick={() => s({ mix: 1 }, true)} title="A bit of both" art={<Bars h={[0.9, 0.9, 0.9]} colors={[C1, C1, C2]} />} />
                <Choice on={a.mix === 2} onClick={() => s({ mix: 2 }, true)} title="Mix it up" sub="Variety keeps me awake" art={<Bars h={[0.9, 0.9, 0.9]} colors={[C1, C2, C3]} />} />
              </div>
            ),
          },
        ]
      : []),
    {
      id: "pace",
      title: "How should the work spread out?",
      body: (a, s) => (
        <div className="grid gap-2">
          <Choice on={a.pace === 0} onClick={() => s({ pace: 0 }, true)} title="Start strong" sub="Most work early, calmer at the end" art={<Bars h={[1, 0.8, 0.6, 0.45, 0.3]} />} />
          <Choice on={a.pace === 1} onClick={() => s({ pace: 1 }, true)} title="Steady" sub="About the same every day" art={<Bars h={[0.65, 0.65, 0.65, 0.65, 0.65]} />} />
          <Choice on={a.pace === 2} onClick={() => s({ pace: 2 }, true)} title="Build up" sub="Ease in, go hard near the exam" art={<Bars h={[0.3, 0.45, 0.6, 0.8, 1]} />} />
        </div>
      ),
    },
    {
      id: "order",
      title: "Chapters in order?",
      body: (a, s) => (
        <div className="grid gap-2">
          <Choice on={a.order === "inorder"} onClick={() => s({ order: "inorder" }, true)} title="In order" sub="1, 2, 3…" />
          <Choice on={a.order === "shuffle"} onClick={() => s({ order: "shuffle" }, true)} title="Shuffle a bit" sub="Keeps it fresh" />
        </div>
      ),
    },
    {
      id: "reps",
      title: "Go over each chapter again later?",
      sub: "Repeats are spaced out: a couple of days later, then about a week.",
      body: (a, s) => (
        <div className="grid gap-2">
          <Choice on={a.reps === 0} onClick={() => s({ reps: 0 }, true)} title="No, once is enough" />
          <Choice on={a.reps === 1} onClick={() => s({ reps: 1 }, true)} title="Once more" sub="Recommended" />
          <Choice on={a.reps === 2} onClick={() => s({ reps: 2 }, true)} title="Twice" sub="For things that need to stick" />
        </div>
      ),
    },
    {
      id: "reviewDays",
      title: "Review days right before each exam?",
      sub: "Days for going over the whole course.",
      body: (a, s) => (
        <div className="grid grid-cols-4 gap-2">
          {([0, 1, 2, 3] as const).map((n) => (
            <button
              key={n}
              onClick={() => s({ reviewDays: n }, true)}
              aria-pressed={a.reviewDays === n}
              className={`flex flex-col items-center rounded-lg border-2 py-3 hover:bg-hover ${a.reviewDays === n ? "border-accent bg-hover" : "border-line"}`}
            >
              <span className="text-2xl font-bold tabular-nums">{n}</span>
              <span className="text-xs text-muted">{n === 1 ? "day" : "days"}</span>
            </button>
          ))}
        </div>
      ),
    },
    {
      id: "spare",
      title: "Keep spots free for catching up?",
      body: (a, s) => (
        <div className="grid gap-2">
          <Choice on={a.spare === 0} onClick={() => s({ spare: 0 }, true)} title="No, fill it up" />
          <Choice on={a.spare === 1} onClick={() => s({ spare: 1 }, true)} title="A few" sub="Some every week" />
          <Choice on={a.spare === 2} onClick={() => s({ spare: 2 }, true)} title="Plenty" sub="Some every few days" />
        </div>
      ),
    },
    ...(hasEstimates
      ? [
          {
            id: "blockMin",
            title: "How long is one study block?",
            sub: "Chapters with a time estimate get as many blocks as they need.",
            body: (a: PlanAnswers, s: (p: Partial<PlanAnswers>, n?: boolean) => void) => (
              <div className="grid grid-cols-3 gap-2">
                {[45, 60, 90, 120, 180].map((m) => (
                  <button
                    key={m}
                    onClick={() => s({ blockMin: m }, true)}
                    aria-pressed={a.blockMin === m}
                    className={`rounded-lg border-2 py-3 font-semibold hover:bg-hover ${a.blockMin === m ? "border-accent bg-hover" : "border-line"}`}
                  >
                    {m < 60 ? `${m} min` : `${m / 60} h`}
                  </button>
                ))}
                <button
                  onClick={() => s({ blockMin: null }, true)}
                  aria-pressed={a.blockMin === null}
                  className={`rounded-lg border-2 py-3 text-sm hover:bg-hover ${a.blockMin === null ? "border-accent bg-hover" : "border-line text-muted"}`}
                >
                  1 per chapter
                </button>
              </div>
            ),
          },
        ]
      : []),
    ...(hasAuto
      ? [
          {
            id: "replace",
            title: "You have an earlier smart plan. What should happen to it?",
            body: (a: PlanAnswers, s: (p: Partial<PlanAnswers>, n?: boolean) => void) => (
              <div className="grid gap-2">
                <Choice on={a.replace} onClick={() => s({ replace: true }, true)} title="Replace it" sub="Blocks you ticked off and your own blocks stay" />
                <Choice on={!a.replace} onClick={() => s({ replace: false }, true)} title="Keep it, fill the gaps" />
              </div>
            ),
          },
        ]
      : []),
  ];

  const q = questions[Math.min(step, questions.length - 1)];

  const go = (dir: 1 | -1) => {
    if (dir === 1 && step >= questions.length - 1) showPlan();
    else setStep((x) => Math.min(questions.length - 1, Math.max(0, x + dir)));
  };

  const showPlan = () => {
    setSkipped([]);
    setFrozenW(weights);
    setSeedBase((x) => x + 101);
    setPhase("plan");
  };

  // The plan for these answers; Reroll changes the seed and skips plans you already saw.
  const plan = useMemo(() => {
    if (phase !== "plan" || !frozenW) return null;
    const { list } = makeCandidates(input, frozenW, seedBase);
    return pickPlan(list, new Set(skipped.map((c) => c.sig)), seedBase);
  }, [phase, frozenW, input, seedBase, skipped]);
  const shown: Feats[] = skipped.map((c) => c.feats);

  const reroll = () => {
    if (plan) setSkipped((l) => [...l, plan]);
    setSeedBase((x) => x + 1);
  };

  const use = () => {
    if (!plan) return;
    const old = answers.replace ? blocks.filter((b) => !isWeekBlock(b) && b.auto && !b.done) : [];
    old.forEach((b) => remove("blocks", b.id, { silent: true }));
    plan.blocks.forEach((b) => insert("blocks", b));
    const id = plan.blocks[0]?.auto ?? "";
    const delta = prefDelta(plan.feats, shown);
    const cur = profile?.planner_learn;
    setProfile({
      planner_answers: answers,
      planner_learn: shown.length
        ? { w: learn(cur?.w ?? DEFAULT_WEIGHTS, delta, PICK_RATE), n: (cur?.n ?? 0) + 1 }
        : (cur ?? { w: DEFAULT_WEIGHTS, n: 0 }),
      planner_last: { id, feats: plan.feats, from: input.from, exams: input.exams.map((e) => e.id), count: plan.blocks.length },
    });
    if (share) {
      const ctx = buildCtx(input);
      getBackend()
        .contributePlanner(
          anonymize("use", answers, input, ctx, plan.pbs, plan.feats, shown, todayISO().slice(0, 7)),
          shown.length ? delta : null,
        )
        .catch(() => {});
    }
    const missing = Object.values(plan.notPlaced).reduce((a, x) => a + x, 0);
    onDone(
      `Planned ${plan.blocks.length} blocks${old.length ? `, replacing ${old.length} from your earlier smart plan` : ""}.` +
        (missing ? ` ${missing} ${missing === 1 ? "block didn't" : "blocks didn't"} fit; try more blocks a day or fewer days off.` : ""),
    );
  };

  if (!upcoming.length)
    return (
      <Modal title="Smart auto-fill" onClose={onClose} width={480}>
        <p className="text-sm text-muted">Add an upcoming exam with a course first, then I can plan the days before it.</p>
      </Modal>
    );

  return (
    <Modal title={phase === "ask" ? "Smart auto-fill" : "Your plan"} onClose={onClose} width={560}>
      {phase === "ask" ? (
        <div>
          {/* Progress */}
          <div className="mb-4 flex gap-1">
            {questions.map((x, i) => (
              <button
                key={x.id}
                onClick={() => setStep(i)}
                className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-hover"}`}
                aria-label={`Question ${i + 1}`}
              />
            ))}
          </div>
          {step === 0 && saved && (
            <button
              onClick={showPlan}
              className="mb-4 flex w-full items-center gap-2 rounded-lg border-2 border-dashed border-accent px-3 py-2.5 text-left hover:bg-hover"
            >
              <Sparkles size={16} className="text-accent" />
              <span className="flex-1">
                <span className="block font-medium">Same answers as last time</span>
                <span className="block text-xs text-muted">Skip the questions and go straight to a plan</span>
              </span>
              <ChevronRight size={16} />
            </button>
          )}
          <h3 className="text-lg font-semibold">{q.title}</h3>
          {q.sub && <p className="mb-3 text-sm text-muted">{q.sub}</p>}
          <div className={q.sub ? "" : "mt-3"}>{q.body(answers, set)}</div>
          <div className="mt-5 flex items-center gap-2">
            <button className="btn" onClick={() => go(-1)} disabled={step === 0}>
              <ArrowLeft size={14} /> Back
            </button>
            <span className="text-xs text-muted tabular-nums">
              {step + 1} / {questions.length}
            </span>
            <button
              className={`btn ml-auto ${q.multi || step === questions.length - 1 ? "btn-primary" : ""}`}
              onClick={() => go(1)}
              disabled={q.id === "exams" && !nChosen}
            >
              {step === questions.length - 1 ? "Make my plan" : q.multi ? "Next" : "Skip"} <ChevronRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        <PlanPreview
          plan={plan}
          weights={weights}
          rerolls={shown.length}
          input={input}
          share={share}
          onShare={(v) => setProfile({ planner_share: v })}
          onBack={() => {
            setPhase("ask");
            setStep(0);
          }}
          onReroll={reroll}
          onUse={use}
        />
      )}
    </Modal>
  );
}

function PlanPreview({
  plan,
  weights,
  rerolls,
  input,
  share,
  onShare,
  onBack,
  onReroll,
  onUse,
}: {
  plan: Candidate | null;
  weights: number[];
  rerolls: number;
  input: PlanInput;
  share: boolean;
  onShare: (v: boolean) => void;
  onBack: () => void;
  onReroll: () => void;
  onUse: () => void;
}) {
  const { courses, chapters, lessons, profile } = useData();
  const slotNames = slotsFor(profile);
  const [spin, setSpin] = useState(0);
  if (!plan) return <p className="text-sm text-muted">Planning…</p>;
  const byDate = new Map<string, typeof plan.blocks>();
  for (const b of plan.blocks) byDate.set(b.date, [...(byDate.get(b.date) ?? []), b]);
  const dates = [...byDate.keys()].sort();
  const examOn = new Map(input.exams.map((e) => [e.date, e]));
  // Show every day from the start to the last exam, so free days and exam days are visible too.
  const all: string[] = [];
  const last = input.exams.reduce((m, e) => (e.date > m ? e.date : m), dates[dates.length - 1] ?? input.from);
  for (let d = input.from; d <= last && all.length < 150; d = addDays(d, 1)) all.push(d);
  const why = whyText(plan.feats, weights);
  const missing = Object.values(plan.notPlaced).reduce((a, x) => a + x, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{plan.blocks.length} blocks</span>
        <span className="text-muted">
          {input.exams.length} {input.exams.length === 1 ? "exam" : "exams"} · {longDate(input.from)} to{" "}
          {longDate(last)}
        </span>
        {rerolls > 0 && <span className="text-xs text-muted">Reroll {rerolls}</span>}
      </div>
      {why.length > 0 && (
        <p className="mb-3 flex items-start gap-1.5 rounded-md bg-hover px-3 py-2 text-sm">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-accent" />
          <span>Picked for {why.join(" and ")}.</span>
        </p>
      )}
      {missing > 0 && (
        <p className="mb-3 text-sm text-[var(--st-todo-fg)]">
          {missing} {missing === 1 ? "block doesn't" : "blocks don't"} fit. More blocks a day or fewer days off would help.
        </p>
      )}
      <div className="max-h-[45vh] overflow-y-auto rounded-md border border-line">
        {all.map((d) => {
          const list = (byDate.get(d) ?? []).sort((a, b) => a.slot - b.slot);
          const ex = examOn.get(d);
          const off = isRestDay(d, { plan_rest_days: input.answers.rest, plan_rest_dates: input.restDates });
          if (!list.length && !ex && off) return null;
          return (
            <div key={d} className="flex items-start gap-2 border-b border-line px-2 py-1.5 last:border-b-0">
              <span className={`w-24 shrink-0 pt-0.5 text-xs ${ex ? "font-semibold text-accent" : "text-muted"}`}>{longDate(d)}</span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                {ex && (
                  <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-accent-fg">
                    Exam: {ex.title || courses.find((c) => c.id === ex.course_id)?.name}
                  </span>
                )}
                {list.map((b, i) => {
                  const c = courses.find((x) => x.id === b.course_id);
                  const label =
                    chapters.find((x) => x.id === b.chapter_id)?.title ??
                    lessons.find((x) => x.id === b.lesson_id)?.title ??
                    `Whole course: ${c?.name ?? ""}`;
                  return (
                    <span
                      key={i}
                      title={`${slotNames[b.slot] ?? ""} · ${c?.name ?? ""}`}
                      className="flex max-w-full items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs"
                      style={{ borderLeft: `3px solid ${tagFg(c?.color ?? "gray")}` }}
                    >
                      {b.kind === "review" && <RotateCcw size={10} className="shrink-0 text-muted" />}
                      <span className="truncate">{label}</span>
                    </span>
                  );
                })}
                {!list.length && !ex && <span className="text-xs text-muted">Free</span>}
              </div>
            </div>
          );
        })}
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-muted">
        <input type="checkbox" className="mt-0.5" checked={share} onChange={(e) => onShare(e.target.checked)} />
        <span>
          Help the planner learn: share this plan anonymously (no course names, chapters or dates, only &quot;course 1,
          day 3, morning&quot; and your answers).
        </span>
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn" onClick={onBack}>
          <ArrowLeft size={14} /> Change answers
        </button>
        <button
          className="btn ml-auto"
          onClick={() => {
            setSpin((s) => s + 1);
            onReroll();
          }}
          title="Show another plan for the same answers"
        >
          <Dices size={14} style={{ transform: `rotate(${spin * 180}deg)`, transition: "transform .3s" }} /> Reroll
        </button>
        <button className="btn btn-primary" onClick={onUse} disabled={!plan.blocks.length}>
          <Check size={14} /> Use this plan
        </button>
      </div>
    </div>
  );
}
