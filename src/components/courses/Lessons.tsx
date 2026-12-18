"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, Link2, Plus, Trash2, X } from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { LESSON_STATUSES, NEXT_LESSON_STATUS, formatLessonDate, isBehind } from "@/lib/lessons";
import type { Course, Lesson, LessonStatus } from "@/lib/types";
import { SortableList } from "../Sortable";
import { InlineEdit, MenuItem, Popover } from "../ui";
import { dateLocale, t } from "@/lib/i18n";

export function LessonStatusLabel({ status }: { status: LessonStatus }) {
  const s = LESSON_STATUSES.find((x) => x.id === status)!;
  return (
    <span
      className="inline-block w-[68px] shrink-0 rounded px-1.5 text-center text-[11px] font-medium leading-5"
      style={{
        background: `color-mix(in srgb, var(--st-${s.palette}) 18%, transparent)`,
        color: `var(--st-${s.palette}-fg)`,
      }}
    >
      {s.label}
    </span>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString(dateLocale(), { month: "short" }),
);

/** Day and month only, or nothing. */
function LessonDate({ lesson }: { lesson: Lesson }) {
  const { update } = useData();
  const [m, d] = lesson.date ? lesson.date.split("-").map(Number) : [0, 0];
  const set = (month: number, day: number) => {
    const max = new Date(2000, month, 0).getDate(); // 2000 is a leap year, so 29 Feb is allowed
    update("lessons", lesson.id, {
      date: `${String(month).padStart(2, "0")}-${String(Math.min(day, max)).padStart(2, "0")}`,
    });
  };
  const behind = isBehind(lesson);
  return (
    <Popover
      width={220}
      align="right"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className={`shrink-0 rounded px-1 text-xs tabular-nums ${
            lesson.date
              ? behind
                ? "font-semibold text-[var(--st-todo-fg)]"
                : "text-muted"
              : "text-muted opacity-0 group-hover:opacity-100"
          } hover:bg-hover`}
          title={
            lesson.date
              ? behind
                ? t("This lesson was on this day and isn't done yet")
                : t("Change the date")
              : t("Add a date")
          }
        >
          {lesson.date ? formatLessonDate(lesson.date) : <CalendarDays size={13} />}
        </button>
      )}
    >
      {(close) => (
        <div className="p-2">
          <div className="mb-1 text-xs font-medium text-muted">{t("Date (day and month)")}</div>
          <div className="flex gap-1">
            <select
              className="input py-1 text-sm"
              value={d || ""}
              onChange={(e) => set(m || new Date().getMonth() + 1, Number(e.target.value))}
            >
              <option value="" disabled>
                {t("Day")}
              </option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <select
              className="input py-1 text-sm"
              value={m || ""}
              onChange={(e) => set(Number(e.target.value), d || 1)}
            >
              <option value="" disabled>
                {t("Month")}
              </option>
              {MONTHS.map((name, i) => (
                <option key={i} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {lesson.date && (
            <button
              className="mt-2 flex items-center gap-1 text-xs text-muted hover:text-text"
              onClick={() => {
                update("lessons", lesson.id, { date: null });
                close();
              }}
            >
              <X size={12} /> {t("No date")}
            </button>
          )}
        </div>
      )}
    </Popover>
  );
}

/** Which chapters a lesson covers. */
function LessonChapters({ lesson }: { lesson: Lesson }) {
  const { chapters, update } = useData();
  const list = chapters.filter((c) => c.course_id === lesson.course_id);
  const ids = lesson.chapter_ids ?? [];
  const linked = list.filter((c) => ids.includes(c.id));
  return (
    <Popover
      width={260}
      align="right"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className={`flex shrink-0 items-center gap-0.5 rounded px-1 text-xs hover:bg-hover ${
            linked.length ? "text-muted" : "text-muted opacity-0 group-hover:opacity-100"
          }`}
          title={
            linked.length
              ? t("Covers: {join}", { join: linked.map((c) => c.title).join(", ") })
              : t("Link chapters to this lesson")
          }
        >
          <Link2 size={12} />
          {linked.length > 0 && linked.length}
        </button>
      )}
    >
      {() => (
        <div className="max-h-72 overflow-y-auto p-2">
          <div className="mb-1 text-xs font-medium text-muted">{t("Chapters this lesson covers")}</div>
          {list.length === 0 && <p className="py-1 text-sm text-muted">{t("This course has no chapters yet.")}</p>}
          {list.map((c) => {
            const on = ids.includes(c.id);
            return (
              <label
                key={c.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-hover"
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    update("lessons", lesson.id, { chapter_ids: on ? ids.filter((x) => x !== c.id) : [...ids, c.id] })
                  }
                />
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
              </label>
            );
          })}
        </div>
      )}
    </Popover>
  );
}

export function LessonRow({ lesson, handle }: { lesson: Lesson; handle?: React.ReactNode }) {
  const { update, remove } = useData();
  const behind = isBehind(lesson);
  const palette = LESSON_STATUSES.find((s) => s.id === lesson.status)!.palette;
  return (
    <div
      className="mb-1 flex items-center gap-2 rounded-md px-1.5 py-1 text-sm"
      style={{
        background: `var(--st-${palette}-bg)`,
        boxShadow: behind ? "inset 2px 0 0 var(--st-todo)" : undefined,
      }}
    >
      {handle}
      <Popover
        width={150}
        trigger={({ toggle }) => (
          <span className="flex items-center">
            <button
              title={t("Click: next status · Right-click or the arrow: choose (also Ongoing)")}
              onClick={() => {
                const next = NEXT_LESSON_STATUS[lesson.status];
                update("lessons", lesson.id, {
                  status: next,
                  ...(next !== "todo" && { status_at: new Date().toISOString() }),
                });
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                toggle();
              }}
            >
              <LessonStatusLabel status={lesson.status} />
            </button>
            <button
              className="-ml-0.5 flex h-5 w-4 items-center justify-center text-muted opacity-0 group-hover:opacity-100 focus:opacity-100"
              title={t("Choose a status")}
              aria-label={t("Choose a status")}
              onClick={toggle}
            >
              <ChevronDown size={12} />
            </button>
          </span>
        )}
      >
        {(close) =>
          LESSON_STATUSES.map((s) => (
            <MenuItem
              key={s.id}
              active={s.id === lesson.status}
              onClick={() => {
                update("lessons", lesson.id, {
                  status: s.id,
                  ...(s.id !== "todo" && { status_at: new Date().toISOString() }),
                });
                close();
              }}
            >
              <LessonStatusLabel status={s.id} />
            </MenuItem>
          ))
        }
      </Popover>
      <div className="min-w-0 flex-1 truncate text-text">
        <InlineEdit value={lesson.title} onSave={(title) => update("lessons", lesson.id, { title })} />
      </div>
      <LessonChapters lesson={lesson} />
      <LessonDate lesson={lesson} />
      <button
        className="icon-btn opacity-0 group-hover:opacity-100"
        title={t("Delete lesson")}
        onClick={() => remove("lessons", lesson.id)}
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

export function LessonList({ course }: { course: Course }) {
  const { lessons, insert, reorder } = useData();
  const list = lessons.filter((l) => l.course_id === course.id);
  const [draft, setDraft] = useState("");

  const add = () => {
    const title = draft.trim() || t("Lesson {v}", { v: list.length + 1 });
    insert("lessons", { course_id: course.id, title, status: "todo", date: null, sort: nextSort(list) });
    setDraft("");
  };

  return (
    <>
      <SortableList
        items={list}
        onReorder={(ids) => reorder("lessons", ids)}
        renderItem={(l, handle) => <LessonRow lesson={l} handle={handle} />}
      />
      <div className="flex items-center gap-2 px-1.5 py-1 text-sm text-muted">
        <Plus size={14} />
        <input
          className="w-full bg-transparent outline-none placeholder:text-muted"
          placeholder={t('Add lesson… (Enter adds "Lesson {v}")', { v: list.length + 1 })}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </div>
    </>
  );
}

/** Small "N behind" badge for lessons whose date has passed and that aren't done. */
export function BehindBadge({ course }: { course: Course }) {
  const { lessons } = useData();
  const n = lessons.filter((l) => l.course_id === course.id && isBehind(l)).length;
  if (!n) return null;
  return (
    <span
      className="shrink-0 rounded-full px-1.5 text-[11px] font-semibold leading-5"
      style={{ background: "var(--st-todo-bg)", color: "var(--st-todo-fg)" }}
      title={t("{n} {v} already given and not done yet", { n: n, v: n === 1 ? t("lesson") : t("lessons") })}
    >
      {t("{n} behind", { n: n })}
    </span>
  );
}
