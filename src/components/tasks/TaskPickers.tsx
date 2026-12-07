"use client";

import { Check } from "lucide-react";
import { useData } from "@/lib/data";
import { CONTEXT_TYPES, PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { MenuItem, MenuLabel, Popover, Tag } from "../ui";
import { Icon } from "../Icon";

export function StatusPicker({ value, onChange }: { value: TaskStatus; onChange: (s: TaskStatus) => void }) {
  const s = TASK_STATUSES.find((x) => x.id === value)!;
  return (
    <Popover
      width={150}
      trigger={({ toggle }) => (
        <button onClick={toggle}>
          <Tag color={s.color}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
            {s.label}
          </Tag>
        </button>
      )}
    >
      {(close) =>
        TASK_STATUSES.map((o) => (
          <MenuItem
            key={o.id}
            active={o.id === value}
            onClick={() => {
              onChange(o.id);
              close();
            }}
          >
            <Tag color={o.color}>{o.label}</Tag>
          </MenuItem>
        ))
      }
    </Popover>
  );
}

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  const p = PRIORITIES.find((x) => x.id === value)!;
  return (
    <Popover
      width={150}
      trigger={({ toggle }) => (
        <button onClick={toggle}>
          <Tag color={p.color}>{p.label}</Tag>
        </button>
      )}
    >
      {(close) =>
        PRIORITIES.map((o) => (
          <MenuItem
            key={o.id}
            active={o.id === value}
            onClick={() => {
              onChange(o.id);
              close();
            }}
          >
            <Tag color={o.color}>{o.label}</Tag>
          </MenuItem>
        ))
      }
    </Popover>
  );
}

/** Shows a task's context: either a course or one of the user's contexts. */
export function ContextLabel({ task }: { task: Pick<Task, "context_id" | "course_id"> }) {
  const { courses, contexts } = useData();
  if (task.course_id) {
    const c = courses.find((x) => x.id === task.course_id);
    if (c)
      return (
        <Tag color={c.color}>
          <Icon value={c.icon} size={13} />
          {c.name}
        </Tag>
      );
  }
  if (task.context_id) {
    const c = contexts.find((x) => x.id === task.context_id);
    if (c)
      return (
        <Tag color={c.color}>
          <Icon value={c.icon} size={13} />
          {c.name}
        </Tag>
      );
  }
  return <span className="text-sm text-muted">—</span>;
}

/**
 * One dropdown that replaces Notion's separate "Area" and "Course" columns.
 * Courses of the selected semester come first, then your own contexts grouped by type.
 */
export function ContextPicker({
  task,
  onChange,
}: {
  task: Pick<Task, "context_id" | "course_id">;
  onChange: (v: { context_id: string | null; course_id: string | null }) => void;
}) {
  const { contexts, activeTerm, coursesForTerm } = useData();
  const termCourses = coursesForTerm(activeTerm);

  return (
    <Popover
      width={260}
      trigger={({ toggle }) => (
        <button onClick={toggle} className="max-w-full text-left">
          <ContextLabel task={task} />
        </button>
      )}
    >
      {(close) => {
        const pick = (v: { context_id: string | null; course_id: string | null }) => {
          onChange(v);
          close();
        };
        return (
          <div className="max-h-80 overflow-y-auto">
            <MenuItem onClick={() => pick({ context_id: null, course_id: null })}>
              <span className="text-muted">No context</span>
            </MenuItem>
            {termCourses.length > 0 && <MenuLabel>Courses · {activeTerm?.name}</MenuLabel>}
            {termCourses.map((c) => (
              <MenuItem
                key={c.id}
                active={task.course_id === c.id}
                onClick={() => pick({ course_id: c.id, context_id: null })}
              >
                <Tag color={c.color}>
                  <Icon value={c.icon} size={13} /> {c.name}
                </Tag>
                {task.course_id === c.id && <Check size={14} className="ml-auto" />}
              </MenuItem>
            ))}
            {CONTEXT_TYPES.map((type) => {
              const list = contexts.filter((c) => c.type === type.id);
              if (!list.length) return null;
              return (
                <div key={type.id}>
                  <MenuLabel>{type.label}</MenuLabel>
                  {list.map((c) => (
                    <MenuItem
                      key={c.id}
                      active={task.context_id === c.id}
                      onClick={() => pick({ context_id: c.id, course_id: null })}
                    >
                      <Tag color={c.color}>
                        <Icon value={c.icon} size={13} /> {c.name}
                      </Tag>
                      {task.context_id === c.id && <Check size={14} className="ml-auto" />}
                    </MenuItem>
                  ))}
                </div>
              );
            })}
            <a
              href="/settings"
              className="mt-1 block border-t border-line px-2 py-1.5 text-xs text-muted hover:text-text"
            >
              Manage contexts in Settings →
            </a>
          </div>
        );
      }}
    </Popover>
  );
}
