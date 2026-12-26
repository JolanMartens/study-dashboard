"use client";

/** A task on phones: its row in a list, and the sheet to change everything about it with taps. */
import { useState } from "react";
import { CalendarDays, Repeat as RepeatIcon, Trash2 } from "lucide-react";
import { useData } from "@/lib/data";
import { PRIORITIES, TASK_STATUSES, tagBg, tagFg } from "@/lib/constants";
import { dueInfo, todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import type { Task } from "@/lib/types";
import { Icon } from "../Icon";
import { Modal } from "../ui";
import { PlayButton } from "../focus/PlayButton";
import { REPEATS } from "../tasks/TasksTable";
import { Chip, ChipRow, SheetTitle, Tick } from "./kit";
import { t } from "@/lib/i18n";

export type TaskDraft = Pick<Task, "priority" | "context_id" | "course_id" | "due_date" | "repeat">;

const label = "mt-4 mb-2 text-xs font-semibold text-muted";

/** When, how important, what for and how often. Used for a new task and for one you open. */
export function TaskFields({ value, onChange }: { value: TaskDraft; onChange: (patch: Partial<TaskDraft>) => void }) {
  const { coursesForTerm, activeTerm, courses, contexts } = useData();
  const today = todayISO();
  const monday = addDays(today, (8 - new Date(today + "T12:00").getDay()) % 7 || 7);
  const quick: [string, string][] = [
    [today, t("Today")],
    [addDays(today, 1), t("Tomorrow")],
    [monday, t("Next Monday")],
  ];
  const own = value.due_date && !quick.some(([d]) => d === value.due_date);
  // This semester's courses, and the task's own one if it's from another semester.
  const term = coursesForTerm(activeTerm);
  const other = courses.find((c) => c.id === value.course_id && !term.includes(c));
  return (
    <>
      <div className={label}>{t("When")}</div>
      <ChipRow>
        {quick.map(([d, name]) => (
          <Chip
            key={d}
            on={value.due_date === d}
            onClick={() => onChange({ due_date: value.due_date === d ? null : d })}
          >
            {name}
          </Chip>
        ))}
        <label
          className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${
            own ? "bg-accent text-accent-fg" : "bg-hover"
          }`}
        >
          <CalendarDays size={15} /> {own ? dueInfo(value.due_date!).label : t("Pick a date")}
          <input
            type="date"
            className="absolute inset-0 h-full w-full opacity-0"
            aria-label={t("Pick a date")}
            value={value.due_date ?? ""}
            onChange={(e) => onChange({ due_date: e.target.value || null })}
            onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
          />
        </label>
      </ChipRow>

      <div className={label}>{t("What for")}</div>
      <ChipRow>
        {(other ? [other, ...term] : term).map((c) => (
          <Chip
            key={c.id}
            on={value.course_id === c.id}
            style={{
              background: tagBg(c.color),
              color: tagFg(c.color),
              boxShadow: `inset 0 0 0 1.5px ${tagFg(c.color)}`,
            }}
            onClick={() => onChange({ course_id: value.course_id === c.id ? null : c.id, context_id: null })}
          >
            <Icon value={c.icon} size={14} />
            <span className="max-w-40 truncate">{c.name}</span>
          </Chip>
        ))}
        {contexts.map((c) => (
          <Chip
            key={c.id}
            on={value.context_id === c.id}
            style={{
              background: tagBg(c.color),
              color: tagFg(c.color),
              boxShadow: `inset 0 0 0 1.5px ${tagFg(c.color)}`,
            }}
            onClick={() => onChange({ context_id: value.context_id === c.id ? null : c.id, course_id: null })}
          >
            <Icon value={c.icon} size={14} />
            <span className="max-w-40 truncate">{c.name}</span>
          </Chip>
        ))}
      </ChipRow>

      <div className={label}>{t("Priority")}</div>
      <div className="flex gap-2">
        {PRIORITIES.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={value.priority === p.id}
            onClick={() => onChange({ priority: p.id })}
            className={`press min-w-0 flex-1 truncate rounded-xl py-2 text-sm font-medium ${value.priority === p.id ? "" : "bg-hover text-muted"}`}
            style={
              value.priority === p.id
                ? {
                    background: tagBg(p.color),
                    color: tagFg(p.color),
                    boxShadow: `inset 0 0 0 1.5px ${tagFg(p.color)}`,
                  }
                : undefined
            }
          >
            {p.label}
          </button>
        ))}
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm font-medium">
        <RepeatIcon size={15} className="text-muted" />
        <span className="flex-1">{t("Repeat")}</span>
        <select
          className="input w-auto max-w-52"
          value={value.repeat ?? "none"}
          onChange={(e) => onChange({ repeat: e.target.value as Task["repeat"] })}
        >
          {REPEATS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function TaskSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { tasks, courses, update, remove, setTaskStatus } = useData();
  const task = tasks.find((x) => x.id === id);
  if (!task) return null;
  const course = courses.find((c) => c.id === task.course_id);
  return (
    <Modal
      label={t("Task")}
      title={
        <SheetTitle value={task.title} label={t("Task")} onSave={(title) => update("tasks", task.id, { title })} />
      }
      onClose={onClose}
    >
      <div className="flex items-center gap-2">
        {TASK_STATUSES.map((s) => (
          <Chip
            key={s.id}
            on={task.status === s.id}
            style={{
              background: tagBg(s.color),
              color: tagFg(s.color),
              boxShadow: `inset 0 0 0 1.5px ${tagFg(s.color)}`,
            }}
            onClick={() => task.status !== s.id && setTaskStatus(task, s.id)}
          >
            {s.label}
          </Chip>
        ))}
      </div>
      <TaskFields value={task} onChange={(patch) => update("tasks", task.id, patch)} />
      <div className="mt-6 flex items-center gap-2">
        <button
          className="btn flex-1 justify-center text-danger"
          onClick={() => {
            remove("tasks", task.id);
            onClose();
          }}
        >
          <Trash2 size={15} /> {t("Delete")}
        </button>
        <button className="btn btn-primary flex-1 justify-center" onClick={onClose}>
          {t("Done")}
        </button>
      </div>
      {task.status !== "done" && (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-hover px-4 py-2 text-sm font-medium">
          {t("Study on this now")}
          <PlayButton
            link={{
              itemId: task.id,
              courseId: task.course_id ?? null,
              label: course ? `${course.name} · ${task.title}` : task.title,
            }}
          />
        </div>
      )}
    </Modal>
  );
}

/** One task in a list: tick, title, and one quiet line with what it's for and when. */
export function TaskRow({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { courses, contexts, setTaskStatus } = useData();
  const done = task.status === "done";
  const link = courses.find((c) => c.id === task.course_id) ?? contexts.find((c) => c.id === task.context_id);
  // A finished task no longer cares when it was due.
  const due = task.due_date && !done ? dueInfo(task.due_date) : null;
  const hot = !done && (task.priority === "urgent" || task.priority === "high");
  const color = PRIORITIES.find((p) => p.id === task.priority)!.color;
  return (
    <div className="flex items-center gap-2 px-3.5 py-2.5">
      <Tick done={done} onClick={() => setTaskStatus(task, done ? "todo" : "done")} />
      <button className="min-w-0 flex-1 text-left" onClick={onOpen}>
        <span className={`block truncate font-medium ${done ? "text-muted line-through" : ""}`}>{task.title}</span>
        {(link || due) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted">
            {link && (
              <>
                <Icon value={link.icon} size={12} />
                <span className="truncate">{link.name}</span>
              </>
            )}
            {link && due && <span>·</span>}
            {due && (
              <span
                className={`shrink-0 ${due.tone === "overdue" || due.tone === "today" ? "font-semibold" : ""}`}
                style={due.tone === "overdue" ? { color: "var(--st-todo-fg)" } : undefined}
              >
                {due.label}
              </span>
            )}
          </span>
        )}
      </button>
      {task.status === "active" && (
        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--st-active)]" title={t("Active")} />
      )}
      {hot && (
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          style={{ background: tagBg(color), color: tagFg(color) }}
        >
          {PRIORITIES.find((p) => p.id === task.priority)!.label}
        </span>
      )}
    </div>
  );
}

/** Keeps which task's sheet is open. */
export function useTaskSheet() {
  const [id, setId] = useState<string | null>(null);
  return { open: setId, sheet: id && <TaskSheet key={id} id={id} onClose={() => setId(null)} /> };
}
