"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useData } from "@/lib/data";
import { START_TOUR_EVENT, TEMPLATES, type Template } from "@/lib/templates";
import { isFocusZone, type Widget } from "@/lib/types";
import { StackedLogo } from "./Logo";
import { t } from "@/lib/i18n";
import { useIsPhone } from "@/lib/useIsPhone";

/** Replaces the dashboard widgets and layout with a starter template. */
export function useApplyTemplate() {
  const { widgets, insert, remove, setProfile } = useData();
  return useCallback(
    (t: Template) => {
      // Only the dashboard: widgets in My Day's own sidebar and in focus mode stay.
      widgets
        .filter((w) => w.zone !== "day" && !isFocusZone(w.zone))
        .forEach((w) => remove("widgets", w.id, { silent: true }));
      t.widgets.forEach((w, i) =>
        insert("widgets", {
          type: w.type,
          zone: w.zone ?? "right",
          config: w.config ?? {},
          sort: i + 1,
        } as Partial<Widget>),
      );
      setProfile(t.profile);
    },
    [widgets, insert, remove, setProfile],
  );
}

export function TemplatePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
      {TEMPLATES.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          aria-pressed={value === t.id}
          className={`relative rounded-lg border p-3 text-left transition-colors ${
            value === t.id
              ? "border-accent bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]"
              : "border-line hover:bg-hover"
          }`}
        >
          {value === t.id && <Check size={14} className="absolute top-3 right-3 text-accent" />}
          <div className="pr-5 text-sm font-medium">{t.name}</div>
          <div className="mt-0.5 text-xs text-muted">{t.description}</div>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// The guided tour: highlights one part of the app at a time
// ---------------------------------------------------------------------

interface Step {
  /** data-tour of the part to highlight; none shows the card in the middle. */
  target?: string;
  /** Page the step lives on; the tour opens it first. */
  path?: string;
  title: string;
  text: string;
  /** Something to choose right in the tour. */
  extra?: "lessons";
}

const STEPS: Step[] = [
  {
    target: "nav-/",
    path: "/",
    title: t("Your dashboard"),
    text: t("Tasks at the top, your course cards with chapters below, and widgets on the side."),
  },
  {
    target: "add-widget",
    path: "/",
    title: t("Widgets"),
    text: t(
      "Add a focus timer, habits, today's plan and more. Drag a widget by its grip to move it, or its corner to resize.",
    ),
  },
  {
    target: "nav-/day",
    path: "/day",
    title: t("My Day"),
    text: t("Your day on one page. Let's have a quick look around."),
  },
  {
    target: "day-progress",
    path: "/day",
    title: t("Today's progress"),
    text: t(
      "Fills up as you tick things off. Pick how it looks in My Day settings: segments, liquid, or an animal pulling the bar.",
    ),
  },
  {
    target: "day-list",
    path: "/day",
    title: t("One checklist"),
    text: t(
      "Everything for today in one list: what you planned, your exam plan and tasks that are due soon. Tick an item when it's done, or hover it to move it to tomorrow.",
    ),
  },
  {
    target: "day-tabs",
    path: "/day",
    title: t("Plan your week"),
    text: t(
      "Open Planner to fill each day, split into parts like morning and afternoon. Drag tasks and lessons from the To plan panel onto a day.",
    ),
  },
  {
    target: "day-settings",
    path: "/day",
    title: t("My Day settings"),
    text: t(
      "Choose when tasks show up, whether unfinished blocks move to today, the progress style, and if My Day has its own widgets.",
    ),
  },
  {
    target: "nav-/courses",
    path: "/courses",
    title: t("Courses"),
    text: t("Every course of the year, grouped by semester. This is where you set them up."),
  },
  {
    target: "add-course",
    path: "/courses",
    title: t("Add a course"),
    text: t(
      "Give it a name, icon and color, then paste its chapters (and lessons) one per line. Click a chapter's label later to move it forward.",
    ),
  },
  {
    target: "import-courses",
    path: "/courses",
    title: t("Or import them"),
    text: t(
      "Paste your whole course list at once, or a friend's share code to get their course with its chapters and lessons.",
    ),
  },
  {
    path: "/courses",
    title: t("Lessons too?"),
    text: t(
      "Chapters are what you plan for exams. Lessons are for keeping up during the year: tick each one off after class. You can change this any time in Settings, or for one course when you edit it.",
    ),
    extra: "lessons",
  },
  {
    target: "nav-/timetable",
    title: t("Timetable"),
    text: t("Your weekly classes. Paste a TimeEdit (or any iCal) link and it stays up to date by itself."),
  },
  {
    target: "nav-/exams",
    title: t("Exams"),
    text: t("Add your exams and plan which chapters to study each day. Auto-fill can do it for you."),
  },
  {
    target: "nav-/friends",
    title: t("Friends"),
    text: t("Add friends, compare study time, or open a study room and focus together."),
  },
  {
    target: "search",
    title: t("Search or run anything"),
    text: t("Press Ctrl+K to jump anywhere or run a command. Press ? to see every keyboard shortcut."),
  },
  {
    target: "nav-/settings",
    title: t("Make it yours"),
    text: t(
      "Themes, fonts, layout presets, and your data (download or delete) are in Settings. You can restart this tour there.",
    ),
  },
];

/** The tour on phones, where the app looks different (see components/mobile). */
const PHONE_STEPS: Step[] = [
  {
    target: "nav-/",
    path: "/",
    title: t("Home"),
    text: t(
      "Start focusing, see what is coming up and tick off today. Swipe the small cards for your next classes and exams.",
    ),
  },
  {
    target: "quick-add",
    title: t("Add anything"),
    text: t("Tap + on any page for a task, a block in your planner or study time."),
  },
  {
    target: "day-tabs",
    path: "/day",
    title: t("Plan"),
    text: t("Your planner, classes and exams together. Pick a day and swipe for another week."),
  },
  {
    target: "nav-/courses",
    path: "/courses",
    title: t("Courses"),
    text: t("Tap a course for its chapters. Tap the status on the right to move a chapter forward."),
  },
  {
    target: "add-course",
    path: "/courses",
    title: t("Add a course"),
    text: t("Add your courses here. The button next to it has your semesters, and imports courses a friend shared."),
  },
  {
    title: t("Lessons too?"),
    text: t(
      "Chapters are what you plan for exams. Lessons are for keeping up during the year: tick each one off after class. You can change this any time in Settings, or for one course when you edit it.",
    ),
    extra: "lessons",
  },
  {
    target: "nav-/friends",
    title: t("Friends"),
    text: t("Add friends, compare study time, or open a study room and focus together."),
  },
  {
    target: "nav-more",
    title: t("You"),
    text: t("Your stats, settings, themes and search are behind your picture. You can restart this tour in Settings."),
  },
];

/** "Track lessons in all my courses", the same switch as in Settings. */
function LessonsChoice() {
  const { profile, setProfile, courses, update } = useData();
  const on = !!profile?.lessons_default;
  const set = (v: boolean) => {
    setProfile({ lessons_default: v });
    courses.filter((c) => c.track_lessons != null).forEach((c) => update("courses", c.id, { track_lessons: null }));
  };
  return (
    <div className="mb-4 grid grid-cols-2 gap-2">
      {(
        [
          [false, t("Chapters only")],
          [true, t("Lessons in all courses")],
        ] as const
      ).map(([v, label]) => (
        <button
          key={label}
          onClick={() => set(v)}
          aria-pressed={on === v}
          className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm ${
            on === v
              ? "border-accent bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] font-medium"
              : "border-line text-muted hover:bg-hover"
          }`}
        >
          {on === v && <Check size={13} className="text-accent" />}
          {label}
        </button>
      ))}
    </div>
  );
}

function Tour({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const steps = useIsPhone() ? PHONE_STEPS : STEPS;
  const [i, setI] = useState(0);
  const [found, setFound] = useState<{ step: number; rect: DOMRect | null } | null>(null);
  const step = steps[i];
  const rect = found?.step === i ? found.rect : null;

  // Open the step's page first.
  useEffect(() => {
    if (step.path && step.path !== path) router.push(step.path);
  }, [step.path, path, router]);

  useEffect(() => {
    let raf = 0;
    if (!step.target) return;
    const target = step.target;
    // The first visible match: on phones the top bar links are hidden and the bottom tab bar has them,
    // and pages that live under "More" there point at the More button.
    const visible = (sel: string) =>
      [...document.querySelectorAll(sel)].find((el) => el.getBoundingClientRect().width > 0) ?? null;
    const find = () =>
      visible(`[data-tour="${target}"]`) ?? (target.startsWith("nav-") ? visible('[data-tour="nav-more"]') : null);
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = find();
        setFound({ step: i, rect: el ? el.getBoundingClientRect() : null });
      });
    };
    // Wait for the part to show up (a new page takes a moment), bring it into view once,
    // then follow it while the page scrolls.
    let tries = 0;
    let wait: ReturnType<typeof setTimeout>;
    let settle: ReturnType<typeof setTimeout>;
    const first = () => {
      const el = find();
      if (!el && tries++ < 30) {
        wait = setTimeout(first, 100);
        return;
      }
      const r = el?.getBoundingClientRect();
      if (el && r && (r.top < 60 || r.bottom > window.innerHeight - 20))
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      measure();
      settle = setTimeout(measure, 600); // after scrolling
    };
    first();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(wait);
      clearTimeout(settle);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [i, step.target, path]);

  const next = useCallback(() => (i + 1 < steps.length ? setI(i + 1) : onDone()), [i, onDone, steps.length]);
  const back = useCallback(() => setI(Math.max(0, i - 1)), [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, onDone]);

  const pad = 6;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardW = Math.min(step.extra ? 360 : 320, vw - 24);
  const cardH = step.extra ? 300 : 190;
  let left = rect ? rect.left + rect.width / 2 - cardW / 2 : vw / 2 - cardW / 2;
  left = Math.max(12, Math.min(left, vw - cardW - 12));
  const below = rect ? rect.bottom + pad + 12 : Math.max(24, vh / 2 - cardH / 2);
  const placeAbove = rect && below + cardH > vh;
  const top = placeAbove ? undefined : below;
  const bottom = placeAbove && rect ? vh - rect.top + pad + 12 : undefined;

  return (
    <div className="fixed inset-0 z-[70]" data-tour-overlay>
      {/* Clicks outside the card do nothing, so the tour can't be lost by accident. */}
      <div className="absolute inset-0" />
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-lg transition-all duration-200"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(0,0,0,.45), 0 0 0 2px var(--accent)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/45" />
      )}
      <div
        role="dialog"
        aria-label={step.title}
        className="absolute rounded-xl border border-line bg-surface p-4 shadow-xl"
        style={{ left, top, bottom, width: cardW }}
      >
        <div className="mb-1 flex items-center gap-2">
          <span className="text-xs text-muted tabular-nums">
            {i + 1} / {steps.length}
          </span>
          <button className="icon-btn ml-auto h-6 w-6" onClick={onDone} aria-label={t("End the tour")}>
            <X size={14} />
          </button>
        </div>
        <h3 className="mb-1 font-semibold">{step.title}</h3>
        <p className="mb-4 text-sm text-muted">{step.text}</p>
        {step.extra === "lessons" && <LessonsChoice />}
        <div className="flex items-center gap-2">
          <button className="text-sm text-muted hover:text-text" onClick={onDone}>
            {t("Skip tour")}
          </button>
          <span className="flex-1" />
          {i > 0 && (
            <button className="btn py-1 text-sm" onClick={back}>
              <ArrowLeft size={13} /> {t("Back")}
            </button>
          )}
          <button className="btn btn-primary py-1 text-sm" onClick={next}>
            {i + 1 < steps.length ? (
              <>
                {t("Next")} <ArrowRight size={13} />
              </>
            ) : (
              t("Done")
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Welcome for new accounts, then the tour
// ---------------------------------------------------------------------

export function Onboarding() {
  const { profile, setProfile, user } = useData();
  const applyTemplate = useApplyTemplate();
  const router = useRouter();
  const path = usePathname();
  const [pick, setPick] = useState("student");
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    const start = () => {
      if (path !== "/") router.push("/");
      setTouring(true);
    };
    window.addEventListener(START_TOUR_EVENT, start);
    return () => window.removeEventListener(START_TOUR_EVENT, start);
  }, [path, router]);

  const welcome = !!profile?.onboarding_pending && !touring;
  const firstName = (user?.name ?? "").split(" ")[0];

  const finish = (withTour: boolean) => {
    const t = TEMPLATES.find((x) => x.id === pick);
    if (t) applyTemplate(t);
    setProfile({ onboarding_pending: false });
    if (withTour) {
      if (path !== "/") router.push("/");
      setTouring(true);
    }
  };

  return (
    <>
      {welcome && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]">
          <div
            className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-2xl"
            role="dialog"
            aria-label={t("Welcome")}
          >
            <div className="mb-4 flex justify-center">
              <StackedLogo width={150} />
            </div>
            <h2 className="mb-1 text-center text-xl font-semibold">
              {t("Welcome{v}!", { v: firstName ? `, ${firstName}` : "" })}
            </h2>
            <p className="mb-5 text-center text-sm text-muted">
              {t("Pick a starting layout for your dashboard. You can change everything later.")}
            </p>
            <TemplatePicker value={pick} onChange={setPick} />
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                className="text-sm text-muted hover:text-text"
                onClick={() => setProfile({ onboarding_pending: false })}
              >
                {t("Skip")}
              </button>
              <span className="flex-1" />
              <button className="btn" onClick={() => finish(false)}>
                {t("Use this layout")}
              </button>
              <button className="btn btn-primary" onClick={() => finish(true)}>
                {t("Use it and show me around")} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
      {touring && <Tour onDone={() => setTouring(false)} />}
    </>
  );
}
