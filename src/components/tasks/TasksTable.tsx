"use client";

import { useEffect, useMemo, useState } from "react";
import { AlarmClock, Eye, EyeOff, Plus, Repeat as RepeatIcon, RotateCcw, Trash2 } from "lucide-react";
import { useData } from "@/lib/data";
import { PRIORITY_RANK } from "@/lib/constants";
import { dueInfo, type DueTone } from "@/lib/dates";
import type { Repeat, Task, TaskStatus } from "@/lib/types";
import { ContextPicker, PriorityPicker, StatusPicker } from "./TaskPickers";
import { InlineEdit, MenuItem, Popover } from "../ui";
import { t } from "@/lib/i18n";

const STATUS_RANK: Record<TaskStatus, number> = { active: 0, todo: 1, done: 2 };

const TONE_STYLE: Record<DueTone, React.CSSProperties> = {
  overdue: { color: "var(--st-todo-fg)", fontWeight: 600 },
  today: { color: "var(--st-mastered-fg)", fontWeight: 600 },
  tomorrow: { color: "var(--st-active-fg)", fontWeight: 500 },
  soon: { color: "var(--text)" },
  later: { color: "var(--muted)" },
};

function sortTasks(a: Task, b: Task) {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    a.created_at.localeCompare(b.created_at)
  );
}

export function TasksTable() {
  const { tasks, insert, update, remove, setTaskStatus } = useData();
  const [showDone, setShowDone] = useState(false);
  useEffect(() => {
    const onToggle = () => setShowDone((v) => !v);
    window.addEventListener(TOGGLE_DONE_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_DONE_EVENT, onToggle);
  }, []);
  const [draft, setDraft] = useState("");

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const open = useMemo(() => tasks.filter((t) => t.status !== "done").sort(sortTasks), [tasks]);
  const done = useMemo(
    () =>
      tasks
        .filter((t) => t.status === "done")
        .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")),
    [tasks],
  );

  const setStatus = (t: Task, status: TaskStatus) => setTaskStatus(t, status);

  const addTask = () => {
    const title = draft.trim();
    if (!title) return;
    insert("tasks", {
      title,
      status: "todo",
      priority: "normal",
      context_id: null,
      course_id: null,
      due_date: null,
    });
    setDraft("");
  };

  const row = (tk: Task) => (
    <div
      key={tk.id}
      className={`group flex flex-wrap items-center border-b border-line py-1 text-sm hover:bg-hover/50 sm:grid sm:py-0 sm:grid-cols-[96px_minmax(160px,1fr)_minmax(140px,220px)_96px_150px_32px] ${
        tk.status === "done" ? "opacity-60" : ""
      }`}
    >
      <div className="px-2 py-1.5">
        <StatusPicker value={tk.status} onChange={(s) => setStatus(tk, s)} />
      </div>
      {/* Phones: status, title and delete on the first line, the rest on a second line */}
      <div className={`min-w-0 flex-1 truncate px-2 py-1.5 ${tk.status === "done" ? "line-through" : ""}`}>
        <InlineEdit value={tk.title} onSave={(title) => update("tasks", tk.id, { title })} />
      </div>
      <div className="order-5 basis-full sm:hidden" />
      <div className="order-5 min-w-0 max-w-[45%] truncate px-2 py-1 sm:order-none sm:max-w-none sm:py-1.5">
        <ContextPicker task={tk} onChange={(v) => update("tasks", tk.id, v)} />
      </div>
      <div className="order-5 px-2 py-1 sm:order-none sm:py-1.5">
        <PriorityPicker value={tk.priority} onChange={(priority) => update("tasks", tk.id, { priority })} />
      </div>
      <div className="order-5 flex items-center gap-2 px-2 py-1 sm:order-none sm:py-1.5">
        <DueCell task={tk} onChange={(due_date) => update("tasks", tk.id, { due_date })} />
        <RepeatPicker task={tk} onChange={(repeat) => update("tasks", tk.id, { repeat })} />
      </div>
      <div className="order-3 flex justify-end pr-1 opacity-0 group-hover:opacity-100 sm:order-none">
        {tk.status === "done" ? (
          <button className="icon-btn" title={t("Move back to To-do")} onClick={() => setStatus(tk, "todo")}>
            <RotateCcw size={14} />
          </button>
        ) : (
          <button className="icon-btn" title={t("Delete task")} onClick={() => remove("tasks", tk.id)}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-lg font-semibold">{t("Tasks & To-dos")}</h2>
        <span className="text-sm text-muted">{open.length}</span>
        <button className="btn ml-auto py-1 text-xs" onClick={() => setShowDone((s) => !s)}>
          {showDone ? <EyeOff size={14} /> : <Eye size={14} />}
          {showDone ? t("Hide done") : t("Show done ({doneCount})", { doneCount: doneCount })}
        </button>
      </div>
      <div className="overflow-x-auto">
        <div className="sm:min-w-[700px]">
          <div className="hidden grid-cols-[96px_minmax(160px,1fr)_minmax(140px,220px)_96px_150px_32px] border-b border-line text-xs text-muted sm:grid">
            <div className="px-2 py-1.5">{t("Status")}</div>
            <div className="px-2 py-1.5">{t("Task")}</div>
            <div className="px-2 py-1.5">{t("Context")}</div>
            <div className="px-2 py-1.5">{t("Priority")}</div>
            <div className="px-2 py-1.5">{t("Due")}</div>
            <div />
          </div>
          {open.map(row)}
          <div className="flex items-center gap-2 border-b border-line px-2 py-1.5 text-sm">
            <Plus size={14} className="text-muted" />
            <input
              className="w-full bg-transparent outline-none placeholder:text-muted"
              id="new-task-input"
              placeholder={t("New task… (press Enter, or N from anywhere)")}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTask()}
            />
          </div>
          {showDone && (
            <>
              <div className="px-2 pb-1 pt-4 text-xs font-medium text-muted">{t("Done")}</div>
              {done.length ? (
                done.map(row)
              ) : (
                <div className="px-2 py-2 text-sm text-muted">{t("No done tasks yet.")}</div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function DueCell({ task, onChange }: { task: Task; onChange: (d: string | null) => void }) {
  const info = task.due_date ? dueInfo(task.due_date) : null;
  return (
    <label className="relative flex w-full cursor-pointer items-center gap-1">
      <span
        className="truncate"
        style={info && task.status !== "done" ? TONE_STYLE[info.tone] : { color: "var(--muted)" }}
      >
        {info ? info.label : <span className="opacity-0 group-hover:opacity-100">{t("Add date")}</span>}
      </span>
      <input
        type="date"
        className="absolute inset-0 cursor-pointer opacity-0"
        value={task.due_date ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
      />
    </label>
  );
}

/** A short strip at the top of the dashboard with overdue and soon-due tasks. */
export function DueSoon() {
  const { tasks } = useData();
  const soon = tasks
    .filter((t) => t.status !== "done" && t.due_date)
    .map((t) => ({ t, info: dueInfo(t.due_date!) }))
    .filter(({ info }) => info.tone === "overdue" || info.tone === "today" || info.tone === "tomorrow")
    .sort((a, b) => a.t.due_date!.localeCompare(b.t.due_date!));
  if (!soon.length) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
      <span className="flex items-center gap-1.5 font-medium">
        <AlarmClock size={14} className="text-[var(--st-todo-fg,var(--muted))]" /> {t("Due soon")}
      </span>
      {soon.map(({ t, info }) => (
        <span key={t.id} className="rounded-md bg-hover px-2 py-0.5">
          <span style={TONE_STYLE[info.tone]}>{info.label}</span> · {t.title}
        </span>
      ))}
    </div>
  );
}

export const REPEATS: { id: Repeat; label: string }[] = [
  { id: "none", label: t("Doesn't repeat") },
  { id: "daily", label: t("Every day") },
  { id: "weekdays", label: t("Every weekday (Mon–Fri)") },
  { id: "weekly", label: t("Every week") },
  { id: "monthly", label: t("Every month") },
];

/** Makes a task recurring: when you finish it, the next one appears with the next due date. */
function RepeatPicker({ task, onChange }: { task: Task; onChange: (r: Repeat) => void }) {
  const on = task.repeat && task.repeat !== "none";
  return (
    <Popover
      width={210}
      align="right"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          title={on ? REPEATS.find((r) => r.id === task.repeat)?.label : t("Repeat")}
          className={`icon-btn shrink-0 ${on ? "text-accent" : "opacity-0 group-hover:opacity-100"}`}
        >
          <RepeatIcon size={13} />
        </button>
      )}
    >
      {(close) =>
        REPEATS.map((r) => (
          <MenuItem
            key={r.id}
            active={(task.repeat ?? "none") === r.id}
            onClick={() => {
              onChange(r.id);
              close();
            }}
          >
            {r.label}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

/** Lets the keyboard shortcut H toggle "show done". */
export const TOGGLE_DONE_EVENT = "tasks:toggle-done";
