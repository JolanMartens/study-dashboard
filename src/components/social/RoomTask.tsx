"use client";

import { useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Target,
  X,
} from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { formatMinutes, studyTasks } from "@/lib/stats";
import { Icon } from "../Icon";
import { MenuItem, Popover } from "../ui";
import { isItemDone, useDayItems } from "../day/useDayItems";
import { blockLabel } from "../planner/PlanGrid";
import { useRoom, type RoomTask } from "./Room";
import { dateLocale, t } from "@/lib/i18n";

/**
 * "Working on": pick a chapter or task in a study room. Your room time counts for it; Complete saves the time
 * it took and ticks it off, and you pick the next one. The room's timer never stops for this.
 */
export function RoomTaskPicker({
  showDone = true,
  plain = false,
  pickOnly = false,
  switchButton = false,
}: {
  showDone?: boolean;
  plain?: boolean;
  pickOnly?: boolean;
  /** A "Switch" button that pauses what you're on (not done) and picks the next one, or nothing yet. */
  switchButton?: boolean;
} = {}) {
  const { task, setTask, parkTask, completeTask, done, undoDone, continueDone, taskSeconds, away } = useRoom();
  // Folded by default, so the room stays calm; remembered in this browser.
  const [open, setOpenState] = useState(() => {
    try {
      return localStorage.getItem("room-done-open") === "1";
    } catch {
      return false;
    }
  });
  const setOpen = (v: boolean) => {
    setOpenState(v);
    try {
      localStorage.setItem("room-done-open", v ? "1" : "0");
    } catch {}
  };
  const { courses, chapters, lessons, tasks, contexts, activeTerm, coursesForTerm } = useData();
  const { all: today } = useDayItems(todayISO());
  const [q, setQ] = useState("");

  const courseName = (id: string | null | undefined) => courses.find((c) => c.id === id)?.name;
  const planned: RoomTask[] = today
    .filter((it) => !isItemDone(it) && (it.kind === "task" || it.block.kind !== "sport"))
    .map((it) => {
      if (it.kind === "task") {
        const c = courseName(it.task.course_id);
        return {
          kind: "task",
          itemId: it.task.id,
          courseId: it.task.course_id ?? null,
          label: c ? `${c} · ${it.task.title}` : it.task.title,
        };
      }
      const b = it.block;
      const course = courses.find((c) => c.id === b.course_id);
      const name = blockLabel(
        b,
        course,
        chapters.find((c) => c.id === b.chapter_id),
        lessons.find((l) => l.id === b.lesson_id),
      );
      return {
        kind: "block",
        itemId: b.id,
        courseId: b.kind === "custom" ? null : (b.course_id ?? null),
        chapterId: b.chapter_id ?? null,
        lessonId: b.lesson_id ?? null,
        label:
          (course && b.kind !== "custom" ? `${course.name} · ` : "") + (b.kind === "review" ? "Review: " : "") + name,
      };
    });
  const plannedIds = new Set(planned.map((p) => p.itemId));
  const openTasks: RoomTask[] = studyTasks(tasks, contexts)
    .filter((t) => t.status !== "done" && !plannedIds.has(t.id))
    .map((t) => {
      const c = courseName(t.course_id);
      return { kind: "task", itemId: t.id, courseId: t.course_id ?? null, label: c ? `${c} · ${t.title}` : t.title };
    });
  const termCourses = coursesForTerm(activeTerm);
  const openChapters: RoomTask[] = termCourses.flatMap((c) =>
    chapters
      .filter((ch) => ch.course_id === c.id && ch.status !== "mastered")
      .map((ch) => ({
        kind: "chapter" as const,
        itemId: ch.id,
        courseId: c.id,
        chapterId: ch.id,
        label: `${c.name} · ${ch.title}`,
      })),
  );

  const query = q.trim().toLowerCase();
  const groups = [
    { label: t("Today's plan"), items: planned },
    { label: t("Tasks"), items: openTasks },
    { label: t("Chapters"), items: openChapters },
  ]
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (i) => (!query || i.label.toLowerCase().includes(query)) && !(switchButton && task && i.itemId === task.itemId),
      ),
    }))
    .filter((g) => g.items.length);
  const iconOf = (t: RoomTask) => courses.find((c) => c.id === t.courseId)?.icon;
  // The course shows as its icon, so drop its name from the front: long course names hid the chapter/lesson.
  // The full label (course included) shows on hover and is still what search matches and sessions save.
  const shortLabel = (t: { label: string; courseId?: string | null }) => {
    const c = courseName(t.courseId);
    return c && t.label.startsWith(`${c} · `) ? t.label.slice(c.length + 3) : t.label;
  };

  return (
    <div className={plain ? "" : "mb-4 rounded-lg border border-line p-2.5"}>
      {!plain && (
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted">
          <Target size={12} /> {t("Working on")}
          <span className="font-normal">{t("· only you see this; your time counts for it")}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {/* min-w-0 + flex-1 on the wrapper too, or a long name pushes the button out of the room box */}
        <Popover
          width={360}
          className="min-w-0 flex-1 basis-40"
          trigger={({ toggle }) =>
            switchButton ? (
              <button
                className="btn w-full min-w-0 justify-center py-1 text-sm"
                onClick={() => {
                  setQ("");
                  toggle();
                }}
                title={t("Stop on this one for now (it isn't marked done) and pick something else")}
              >
                <ArrowLeftRight size={14} /> {t("Switch")}
              </button>
            ) : (
              <button
                className="btn w-full min-w-0 justify-between py-1 text-sm"
                onClick={() => {
                  setQ("");
                  toggle();
                }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {task && !pickOnly && iconOf(task) && <Icon value={iconOf(task)!} size={13} />}
                  <span className={`truncate ${task && !pickOnly ? "" : "text-muted"}`} title={task?.label}>
                    {pickOnly ? t("Switch to…") : task ? shortLabel(task) : t("Pick a chapter or task…")}
                  </span>
                </span>
                <ChevronDown size={14} className="shrink-0 text-muted" />
              </button>
            )
          }
        >
          {(close) => (
            <div>
              <div className="sticky -top-1 z-10 -mx-1 -mt-1 bg-surface p-1">
                <input
                  autoFocus
                  className="input"
                  placeholder={t("Search…")}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {switchButton && task && (
                <MenuItem
                  onClick={() => {
                    parkTask(null);
                    close();
                  }}
                >
                  <Pause size={13} /> {t("Pause this one, pick something later")}
                </MenuItem>
              )}
              {groups.length === 0 && (
                <p className="px-2 py-3 text-sm text-muted">
                  {query ? t("Nothing matches “{q}”.", { q: q }) : t("No open tasks or chapters. Add some first.")}
                </p>
              )}
              {groups.map((g) => (
                <div key={g.label} className="mt-1">
                  <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                    {g.label}
                  </div>
                  {g.items.slice(0, 40).map((it) => (
                    <MenuItem
                      key={it.kind + it.itemId}
                      active={task?.itemId === it.itemId}
                      onClick={() => {
                        if (switchButton) parkTask(it);
                        else setTask(it);
                        close();
                      }}
                    >
                      {iconOf(it) ? <Icon value={iconOf(it)!} size={13} /> : <span className="w-[13px]" />}
                      <span className="min-w-0 flex-1 truncate" title={it.label}>
                        {shortLabel(it)}
                      </span>
                    </MenuItem>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Popover>
        {task && !pickOnly && (
          <>
            <span
              className={`flex shrink-0 items-center gap-1 rounded-md bg-hover px-2 py-1 text-sm font-semibold tabular-nums ${away ? "text-muted" : ""}`}
              title={
                away ? t("Time on this one (paused while you're on a break)") : t("Time on this one, in this room")
              }
            >
              {away ? <Coffee size={13} /> : <Clock size={13} className="text-muted" />}
              {clock(taskSeconds)}
            </span>
            <button
              className="btn btn-primary py-1 text-sm"
              onClick={completeTask}
              title={t("Save the time it took, tick it off and pick the next one. The room timer keeps going.")}
            >
              <Check size={14} /> {t("Complete")}
            </button>
            <button
              className="icon-btn"
              onClick={() => setTask(null)}
              title={t("Stop working on this (time so far is saved)")}
            >
              <X size={14} />
            </button>
          </>
        )}
      </div>
      {showDone && done.length > 0 && (
        <div className="mt-2.5 border-t border-line pt-2">
          <button
            className="flex w-full items-center gap-1.5 text-left text-xs text-muted hover:text-text"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            <ChevronRight size={13} className={`transition-transform ${open ? "rotate-90" : ""}`} />
            <span className="font-medium">{t("Done in this room ({length})", { length: done.length })}</span>
            <span className="ml-auto tabular-nums">{formatMinutes(done.reduce((a, d) => a + d.minutes, 0))}</span>
          </button>
          {open && (
            // A timeline going down: newest on top, a line joining the dots.
            <ol className="relative mt-2 ml-[7px] border-l border-line pl-4">
              {done.map((d, i) => (
                <li key={d.at + ":" + i} className="relative pb-2.5 last:pb-0">
                  <span
                    className="absolute -left-[23px] top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full text-white"
                    style={{ background: d.parked ? "var(--muted)" : "var(--st-ready)" }}
                  >
                    {d.parked ? <Pause size={8} fill="currentColor" /> : <Check size={9} strokeWidth={3} />}
                  </span>
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      {courses.find((c) => c.id === d.courseId) && (
                        <Icon value={courses.find((c) => c.id === d.courseId)!.icon} size={12} />
                      )}
                      <span className="truncate" title={d.label}>
                        {shortLabel(d)}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {d.minutes ? formatMinutes(d.minutes) : t("< 1 min")} ·{" "}
                      {new Date(d.at).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {d.task && (
                      <button
                        className="shrink-0 rounded px-1 text-xs text-muted hover:bg-hover hover:text-text"
                        onClick={() => continueDone(d.at)}
                        title={t("Work on it some more: it stays done, and the time adds to what it took so far")}
                      >
                        <Play size={10} className="mr-0.5 inline align-[-1px]" />
                        {t("Continue")}
                      </button>
                    )}
                    <button
                      className="shrink-0 rounded px-1 text-xs text-muted hover:bg-hover hover:text-text"
                      onClick={() => undoDone(d.at)}
                      title={t("Not done after all: put its status back and work on it again. The time stays saved.")}
                    >
                      <RotateCcw size={11} className="mr-0.5 inline align-[-1px]" />
                      {t("Undo")}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

/** 4:05 or 1:04:05. */
export function clock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
