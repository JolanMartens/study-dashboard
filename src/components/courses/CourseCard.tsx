"use client";

import { useState } from "react";
import { ChevronRight, Link2, NotebookPen, Pin, Plus, Trash2 } from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { confetti } from "@/lib/confetti";
import { CHAPTER_STATUSES, NEXT_CHAPTER_STATUS, chapterStyle } from "@/lib/constants";
import type { Chapter, ChapterStatus, Course } from "@/lib/types";
import { SortableList } from "../Sortable";
import { InlineEdit, MenuItem, Popover } from "../ui";
import { Icon } from "../Icon";
import { BehindBadge, LessonList } from "./Lessons";
import { tracksLessons, useCourseTab } from "@/lib/lessons";

export function ChapterStatusLabel({ status }: { status: ChapterStatus }) {
  const label = CHAPTER_STATUSES.find((s) => s.id === status)!.label;
  return (
    <span
      className="inline-block w-[68px] shrink-0 rounded px-1.5 text-center text-[11px] font-medium leading-5"
      style={{
        background: `color-mix(in srgb, var(--st-${status}) 18%, transparent)`,
        color: `var(--st-${status}-fg)`,
      }}
    >
      {label}
    </span>
  );
}

/** One chapter row, tinted in its status color. Click the label to move to the next status. */
export function ChapterRow({ chapter, handle }: { chapter: Chapter; handle?: React.ReactNode }) {
  const { update, remove, lessons } = useData();
  const inLessons = lessons.filter((l) => l.chapter_ids?.includes(chapter.id));
  // Changing status also stamps the time (used by the daily goal) and celebrates progress.
  const setStatus = (status: ChapterStatus, el?: HTMLElement | null) => {
    update("chapters", chapter.id, {
      status,
      status_at: new Date().toISOString(),
    });
    if (el && (status === "ready" || status === "mastered")) {
      const r = el.getBoundingClientRect();
      confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, status === "mastered" ? "big" : "small");
    }
  };
  return (
    <div
      id={`ch-${chapter.id}`}
      className="mb-1 flex items-center gap-2 rounded-md px-1.5 py-1 text-sm"
      style={chapterStyle(chapter.status)}
    >
      {handle}
      <Popover
        width={150}
        trigger={({ toggle }) => (
          <button
            title="Click: next status · Right-click: choose"
            onClick={(e) => setStatus(NEXT_CHAPTER_STATUS[chapter.status], e.currentTarget)}
            onContextMenu={(e) => {
              e.preventDefault();
              toggle();
            }}
          >
            <ChapterStatusLabel status={chapter.status} />
          </button>
        )}
      >
        {(close) =>
          CHAPTER_STATUSES.map((s) => (
            <MenuItem
              key={s.id}
              active={s.id === chapter.status}
              onClick={() => {
                setStatus(s.id, document.getElementById(`ch-${chapter.id}`));
                close();
              }}
            >
              <ChapterStatusLabel status={s.id} />
            </MenuItem>
          ))
        }
      </Popover>
      <div className="min-w-0 flex-1 truncate text-text">
        <InlineEdit value={chapter.title} onSave={(title) => update("chapters", chapter.id, { title })} />
      </div>
      {inLessons.length > 0 && (
        <span
          className="flex shrink-0 items-center gap-0.5 text-xs text-muted"
          title={`In ${inLessons.length === 1 ? "lesson" : "lessons"}: ${inLessons.map((l) => l.title).join(", ")}`}
        >
          <Link2 size={12} />
          {inLessons.length}
        </span>
      )}
      <button
        className="icon-btn opacity-0 group-hover:opacity-100"
        title="Delete chapter"
        onClick={() => remove("chapters", chapter.id)}
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

export function ChapterList({ course }: { course: Course }) {
  const { chapters, insert, reorder } = useData();
  const list = chapters.filter((c) => c.course_id === course.id);
  const [draft, setDraft] = useState("");

  const add = () => {
    const title = draft.trim();
    if (!title) return;
    insert("chapters", {
      course_id: course.id,
      title,
      status: "todo",
      sort: nextSort(list),
    });
    setDraft("");
  };

  return (
    <>
      <SortableList
        items={list}
        onReorder={(ids) => reorder("chapters", ids)}
        renderItem={(ch, handle) => <ChapterRow chapter={ch} handle={handle} />}
      />
      <div className="flex items-center gap-2 px-1.5 py-1 text-sm text-muted">
        <Plus size={14} />
        <input
          className="w-full bg-transparent outline-none placeholder:text-muted"
          placeholder="Add chapter…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </div>
    </>
  );
}

export function CourseCard({ course, handle }: { course: Course; handle?: React.ReactNode }) {
  const { chapters, lessons, update, profile } = useData();
  const [showNote, setShowNote] = useState(false);
  const withLessons = tracksLessons(course, profile);
  const [tab, setTab] = useCourseTab(profile, course);
  const showing = withLessons ? tab : "chapters";
  const lessonList = withLessons ? lessons.filter((l) => l.course_id === course.id) : [];
  const lessonsDone = lessonList.filter((l) => l.status === "done" || l.status === "reviewed").length;
  const list = chapters.filter((c) => c.course_id === course.id);
  const mastered = list.filter((c) => c.status === "mastered").length;
  const readyOrBetter = list.filter((c) => c.status === "ready" || c.status === "mastered").length;

  return (
    <div className="card p-4">
      <div className={`flex items-center gap-2 ${course.collapsed ? "" : "mb-3 border-b border-line pb-3"}`}>
        {handle && <span className="-ml-1.5 flex">{handle}</span>}
        <button
          className="icon-btn -ml-1 h-6 w-6"
          title={course.collapsed ? "Expand" : "Collapse"}
          aria-expanded={!course.collapsed}
          onClick={() => update("courses", course.id, { collapsed: !course.collapsed })}
        >
          <ChevronRight size={15} className={`transition-transform ${course.collapsed ? "" : "rotate-90"}`} />
        </button>
        <Icon value={course.icon} size={20} />
        <h3 className="min-w-0 flex-1 truncate font-semibold">{course.name}</h3>
        {withLessons && <BehindBadge course={course} />}
        {showing === "lessons" && lessonList.length > 0 && (
          <span className="text-xs text-muted" title="Lessons done / total">
            {lessonsDone}/{lessonList.length}
          </span>
        )}
        {showing === "chapters" && list.length > 0 && (
          <span className="text-xs text-muted" title="Ready or mastered / total">
            {readyOrBetter}/{list.length}
            {mastered > 0 && ` · ${mastered}★`}
          </span>
        )}
        {!course.collapsed && (
          <button
            className={`icon-btn ${course.note ? "text-text" : ""}`}
            title={course.note ? "Show note" : "Add a note"}
            onClick={() => setShowNote((s) => !s)}
          >
            <NotebookPen size={15} />
          </button>
        )}
      </div>
      {course.collapsed ? (
        list.length > 0 && <MiniProgress chapters={list} />
      ) : (
        <>
          {showNote && (
            <textarea
              className="input mb-3 min-h-[80px] text-sm"
              placeholder="Notes for this course: exam info, links, reminders…"
              defaultValue={course.note}
              onBlur={(e) => e.target.value !== course.note && update("courses", course.id, { note: e.target.value })}
            />
          )}
          <ChapterLessonTabs course={course} tab={showing} onTab={setTab} />
        </>
      )}
    </div>
  );
}

/**
 * The chapters list, or for a course that tracks lessons a Chapters | Lessons switch with both lists.
 * Swipe left or right on a touch screen to switch. Used on the dashboard cards and the Courses page.
 */
export function ChapterLessonTabs({
  course,
  tab: controlled,
  onTab,
}: {
  course: Course;
  tab?: "chapters" | "lessons";
  onTab?: (t: "chapters" | "lessons") => void;
}) {
  const { profile, update } = useData();
  const withLessons = tracksLessons(course, profile);
  const [own, setOwn] = useCourseTab(profile, course);
  const tab = controlled ?? own;
  const setTab = onTab ?? setOwn;
  const showing = withLessons ? tab : "chapters";
  const [swipe, setSwipe] = useState<{ x: number; y: number } | null>(null);
  const swipeHandlers = withLessons
    ? {
        onPointerDown: (e: React.PointerEvent) => e.pointerType === "touch" && setSwipe({ x: e.clientX, y: e.clientY }),
        onPointerUp: (e: React.PointerEvent) => {
          if (!swipe) return;
          const dx = e.clientX - swipe.x;
          if (Math.abs(dx) > 60 && Math.abs(e.clientY - swipe.y) < 40) setTab(dx < 0 ? "lessons" : "chapters");
          setSwipe(null);
        },
        onPointerCancel: () => setSwipe(null),
      }
    : {};
  return (
    <>
      {withLessons && (
        <div className="mb-2 flex items-center rounded-lg bg-hover p-0.5 text-xs font-medium" role="tablist">
          {(["chapters", "lessons"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={showing === t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-md py-1 capitalize transition-colors ${
                showing === t ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"
              }`}
            >
              {t}
            </button>
          ))}
          {/* Pin: always open this course on the list you're looking at. */}
          <button
            onClick={() => update("courses", course.id, { pin_tab: course.pin_tab === showing ? null : showing })}
            aria-pressed={course.pin_tab === showing}
            title={
              course.pin_tab === showing
                ? `Pinned to ${showing}. Click to follow the dashboard switch again`
                : `Always open this course on ${showing}`
            }
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
              course.pin_tab ? "text-accent" : "text-muted/60 hover:text-text"
            }`}
          >
            <Pin size={12} className={course.pin_tab === showing ? "fill-current" : ""} />
          </button>
        </div>
      )}
      <div {...swipeHandlers} className="touch-pan-y">
        {showing === "chapters" ? <ChapterList course={course} /> : <LessonList course={course} />}
      </div>
    </>
  );
}

/** A thin bar split by chapter status, shown on a folded course card. */
function MiniProgress({ chapters }: { chapters: Chapter[] }) {
  return (
    <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Chapter progress">
      {CHAPTER_STATUSES.map((s) => {
        const n = chapters.filter((c) => c.status === s.id).length;
        return n ? (
          <div
            key={s.id}
            title={`${s.label}: ${n}`}
            style={{ flexGrow: n, background: `var(--st-${s.id})` }}
            className="h-full first:rounded-l-full last:rounded-r-full"
          />
        ) : null;
      })}
    </div>
  );
}
