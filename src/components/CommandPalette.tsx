"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarCheck,
  CheckCircle2,
  Keyboard,
  LayoutDashboard,
  Maximize2,
  Moon,
  Palette,
  Play,
  Plus,
  Rows3,
  Search,
  Settings,
  Timer,
  Users,
  Eye,
  LayoutGrid,
  Sun,
} from "lucide-react";
import { useData } from "@/lib/data";
import { THEMES } from "@/lib/themes";
import { Icon } from "./Icon";
import { TOGGLE_DONE_EVENT } from "./tasks/TasksTable";
import { useLayoutPresets } from "./LayoutPresets";
import { FOCUS_MODE_EVENT, TOGGLE_TIMER_EVENT, useTimer } from "./focus/TimerProvider";
import { clickHashTarget } from "@/lib/useHashOpen";
import { todayISO } from "@/lib/dates";
import { isItemDone, useDayItems } from "./day/useDayItems";
import { blockLabel } from "./planner/PlanGrid";
import { t } from "@/lib/i18n";

export const OPEN_PALETTE_EVENT = "palette:open";
export const SHOW_SHORTCUTS_EVENT = "shortcuts:open";

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

/**
 * The command palette: press Ctrl+K (⌘K on a Mac), type a few letters and press Enter.
 * One search box to jump anywhere or do anything without the mouse.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  return open ? <Palette_ onClose={() => setOpen(false)} /> : null;
}

function Palette_({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const data = useData();
  const { tasks, courses, terms, years, profile, setProfile, insert, setActiveTerm, setTaskStatus, activeTerm } = data;
  const { presets, active: activePreset, apply: applyPreset } = useLayoutPresets();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const go = (href: string) => path !== href && router.push(href);
  /** Goes to a page and opens one of its menus or windows (the ones marked data-hash-open). */
  const goOpen = (href: string, id: string) => (path === href ? clickHashTarget(id) : router.push(`${href}#${id}`));
  const { all: todayItems } = useDayItems(todayISO());
  const { startLinked } = useTimer();
  // The first thing on today's plan that isn't done (and isn't sport): the timer can start on it.
  const nextUp = todayItems.find((it) => !isItemDone(it) && (it.kind === "task" || it.block.kind !== "sport"));
  const commands = useMemo<Command[]>(() => {
    const mode = THEMES.find((t) => t.id === profile?.theme)?.mode ?? "light";
    const termCourseIds = new Set(data.coursesForTerm(activeTerm).map((c) => c.id));
    const list: Command[] = [
      {
        id: "nav-/",
        group: "Go to",
        label: t("Dashboard"),
        icon: <LayoutDashboard size={15} />,
        run: () => go("/"),
      },
      {
        id: "nav-/courses",
        group: "Go to",
        label: t("Courses"),
        icon: <BookOpen size={15} />,
        run: () => go("/courses"),
      },
      {
        id: "nav-/timetable",
        group: "Go to",
        label: t("Timetable"),
        icon: <CalendarDays size={15} />,
        run: () => go("/timetable"),
      },
      {
        id: "nav-/day",
        group: "Go to",
        label: t("My Day"),
        icon: <Sun size={15} />,
        run: () => go("/day"),
      },
      {
        id: "nav-/exams",
        group: "Go to",
        label: t("Exams"),
        icon: <CalendarCheck size={15} />,
        run: () => go("/exams"),
      },
      {
        id: "nav-/stats",
        group: "Go to",
        label: t("Stats"),
        icon: <BarChart3 size={15} />,
        run: () => go("/stats"),
      },
      {
        id: "nav-/friends",
        group: "Go to",
        label: t("Friends"),
        icon: <Users size={15} />,
        run: () => go("/friends"),
      },
      {
        id: "nav-/settings",
        group: "Go to",
        label: t("Settings"),
        icon: <Settings size={15} />,
        run: () => go("/settings"),
      },
      {
        id: "timer",
        group: "Actions",
        label: t("Start or pause the focus timer"),
        hint: "F",
        icon: <Timer size={15} />,
        run: () => window.dispatchEvent(new Event(TOGGLE_TIMER_EVENT)),
      },
      ...(nextUp
        ? [
            {
              id: "start-next",
              group: "Actions",
              label: t("Start the timer on: {v}", {
                v:
                  nextUp.kind === "task"
                    ? nextUp.task.title
                    : blockLabel(
                        nextUp.block,
                        courses.find((c) => c.id === nextUp.block.course_id),
                        data.chapters.find((c) => c.id === nextUp.block.chapter_id),
                        data.lessons.find((l) => l.id === nextUp.block.lesson_id),
                      ),
              }),
              hint: t("Next on today's plan"),
              icon: <Play size={15} />,
              run: () => {
                if (nextUp.kind === "task") {
                  const c = courses.find((x) => x.id === nextUp.task.course_id);
                  return startLinked({
                    itemId: nextUp.task.id,
                    courseId: nextUp.task.course_id ?? null,
                    label: c ? `${c.name} · ${nextUp.task.title}` : nextUp.task.title,
                  });
                }
                const b = nextUp.block;
                const c = courses.find((x) => x.id === b.course_id);
                startLinked({
                  itemId: b.id,
                  courseId: b.kind === "custom" ? null : (b.course_id ?? null),
                  chapterId: b.chapter_id ?? null,
                  lessonId: b.lesson_id ?? null,
                  label:
                    (c && b.kind !== "custom" ? `${c.name} · ` : "") +
                    (b.kind === "review" ? "Review: " : "") +
                    blockLabel(
                      b,
                      c,
                      data.chapters.find((x) => x.id === b.chapter_id),
                      data.lessons.find((l) => l.id === b.lesson_id),
                    ),
                });
              },
            },
          ]
        : []),
      {
        id: "add-exam",
        group: "Actions",
        label: t("Add an exam"),
        icon: <CalendarCheck size={15} />,
        run: () => goOpen("/exams", "add-exam"),
      },
      {
        id: "day-settings",
        group: "Settings",
        label: t("My Day settings"),
        icon: <Settings size={15} />,
        run: () => goOpen("/day", "settings"),
      },
      {
        id: "plan-settings",
        group: "Settings",
        label: t("Exam plan settings"),
        icon: <Settings size={15} />,
        run: () => goOpen("/exams", "plan-settings"),
      },
      {
        id: "calendar-links",
        group: "Settings",
        label: t("Calendar links (timetable)"),
        icon: <Settings size={15} />,
        run: () => goOpen("/timetable", "calendar-links"),
      },
      {
        id: "focus",
        group: "Actions",
        label: t("Focus mode"),
        hint: "Z",
        icon: <Maximize2 size={15} />,
        run: () => window.dispatchEvent(new Event(FOCUS_MODE_EVENT)),
      },
      {
        id: "done",
        group: "Actions",
        label: t("Show or hide done tasks"),
        hint: "H",
        icon: <Eye size={15} />,
        run: () => {
          go("/");
          setTimeout(() => window.dispatchEvent(new Event(TOGGLE_DONE_EVENT)), path === "/" ? 0 : 400);
        },
      },
      {
        id: "dark",
        group: "Actions",
        label: mode === "dark" ? t("Switch to light mode") : t("Switch to dark mode"),
        hint: "D",
        icon: <Moon size={15} />,
        run: () => setProfile({ theme: mode === "dark" ? "light" : "dark" }),
      },
      {
        id: "density",
        group: "Actions",
        label: profile?.density === "compact" ? t("Comfortable density") : t("Compact density"),
        icon: <Rows3 size={15} />,
        run: () =>
          setProfile({
            density: profile?.density === "compact" ? "comfortable" : "compact",
          }),
      },
      {
        id: "shortcuts",
        group: "Actions",
        label: t("Keyboard shortcuts"),
        hint: "?",
        icon: <Keyboard size={15} />,
        run: () => window.dispatchEvent(new Event(SHOW_SHORTCUTS_EVENT)),
      },
      ...(["left_bar", "top_bar", "bottom_bar"] as const).map((k) => ({
        id: k,
        group: "Layout",
        label: t("{v} the {v2}", {
          v: profile?.[k] ? t("Hide") : t("Show"),
          v2: k === "left_bar" ? t("left sidebar") : k === "top_bar" ? t("top bar") : t("bottom bar"),
        }),
        icon: <LayoutGrid size={15} />,
        run: () => setProfile({ [k]: !profile?.[k] }),
      })),
      ...presets.map((p) => ({
        id: `preset-${p.id}`,
        group: "Layout",
        label: t("Layout: {name}", { name: p.name }),
        hint: p.id === activePreset ? "✓" : undefined,
        icon: <LayoutGrid size={15} />,
        run: () => applyPreset(p.id),
      })),
      ...THEMES.map((tk) => ({
        id: `theme-${tk.id}`,
        group: "Theme",
        label: t("Theme: {name}", { name: tk.name }),
        icon: <Palette size={15} />,
        run: () => setProfile({ theme: tk.id }),
      })),
      ...terms.map((t) => ({
        id: `term-${t.id}`,
        group: "Semester",
        label: `${years.find((y) => y.id === t.year_id)?.name ?? ""} · ${t.name}`,
        icon: <CalendarDays size={15} />,
        run: () => setActiveTerm(t.id),
      })),
      ...courses.map((c) => ({
        id: `course-${c.id}`,
        group: "Course",
        label: c.name,
        icon: <Icon value={c.icon} size={15} />,
        run: () => {
          if (!termCourseIds.has(c.id)) return go("/courses");
          if (c.collapsed) data.update("courses", c.id, { collapsed: false });
          go("/");
          setTimeout(
            () => {
              const el = document.getElementById(`course-${c.id}`);
              el?.scrollIntoView({ behavior: "smooth", block: "center" });
              el?.animate([{ boxShadow: "0 0 0 3px var(--accent)" }, { boxShadow: "0 0 0 0 transparent" }], {
                duration: 1200,
              });
            },
            path === "/" ? 50 : 500,
          );
        },
      })),
      ...tasks
        .filter((t) => t.status !== "done")
        .map((t) => ({
          id: `task-${t.id}`,
          group: "Mark done",
          label: t.title,
          icon: <CheckCircle2 size={15} />,
          run: () => setTaskStatus(t, "done"),
        })),
    ];
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, courses, terms, years, profile, activeTerm, path, presets, activePreset, applyPreset, nextUp]);

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean);
    const matched = words.length
      ? commands.filter((c) => {
          const hay = `${c.group} ${t(c.group)} ${c.label}`.toLowerCase();
          return words.every((w) => hay.includes(w));
        })
      : commands.filter((c) => c.group !== "Mark done" && c.group !== "Course");
    const add: Command[] = q
      ? [
          {
            id: "new-task",
            group: "Create",
            label: t("New task: {v}", { v: query.trim() }),
            icon: <Plus size={15} />,
            run: () =>
              insert("tasks", {
                title: query.trim(),
                status: "todo",
                priority: "normal",
                context_id: null,
                course_id: null,
                due_date: null,
              }),
          },
        ]
      : [];
    return [...matched.slice(0, 60), ...add];
  }, [q, query, commands, insert]);

  const sel = Math.min(index, Math.max(0, results.length - 1));
  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  let lastGroup = "";
  return (
    <div
      data-modal-open
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-3 pt-3 sm:px-4 sm:pt-[12vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search size={16} className="text-muted" />
          <input
            autoFocus
            className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-muted"
            placeholder={t("Type a command, a course, a task… or a new task")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((sel + 1) % Math.max(1, results.length));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((sel - 1 + results.length) % Math.max(1, results.length));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(results[sel]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
          />
          <kbd className="rounded border border-line px-1.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto p-1.5">
          {results.length === 0 && (
            <div className="px-3 py-6 text-center text-sm text-muted">{t("Nothing found.")}</div>
          )}
          {results.map((c, i) => {
            const header = c.group !== lastGroup;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {header && <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-muted">{t(c.group)}</div>}
                <button
                  data-index={i}
                  onMouseMove={() => i !== sel && setIndex(i)}
                  onClick={() => run(c)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm ${
                    i === sel ? "bg-hover" : ""
                  }`}
                >
                  <span className="flex w-4 justify-center text-muted">{c.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {c.hint && (
                    <kbd className="rounded border border-line px-1.5 font-mono text-[11px] text-muted">{c.hint}</kbd>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="hidden gap-3 border-t border-line px-4 py-2 text-[11px] text-muted sm:flex">
          <span>{t("↑↓ to choose")}</span>
          <span>{t("Enter to run")}</span>
          <span className="ml-auto">{t("Ctrl K to open anywhere")}</span>
        </div>
      </div>
    </div>
  );
}
