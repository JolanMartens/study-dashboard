"use client";

import { useState } from "react";
import { ChevronRight, Clock, Link2, NotebookPen, Pin, Plus, Trash2 } from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { confetti } from "@/lib/confetti";
import { CHAPTER_STATUSES, NEXT_CHAPTER_STATUS, chapterStyle } from "@/lib/constants";
import type { Chapter, ChapterStatus, Course } from "@/lib/types";
import { SortableList } from "../Sortable";
import { InlineEdit, MenuItem, Popover } from "../ui";
import { Icon } from "../Icon";
import { BehindBadge, LessonList } from "./Lessons";
import { tracksLessons, useCourseTab } from "@/lib/lessons";
import { advTime, chapterEst, progressInTime, shortHours, studiedByChapter, timeSplit } from "@/lib/chapterTime";
import { formatMinutes } from "@/lib/stats";
import { EstPicker } from "../planner/SportDialog";
import { t } from "@/lib/i18n";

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
  const { update, remove, lessons, profile } = useData();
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
            title={t("Click: next status · Right-click: choose")}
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
          title={t("In {v}: {join}", {
            v: inLessons.length === 1 ? t("lesson") : t("lessons"),
            join: inLessons.map((l) => l.title).join(", "),
          })}
        >
          <Link2 size={12} />
          {inLessons.length}
        </span>
      )}
      {advTime(profile) && <ChapterEstButton chapter={chapter} />}
      <button
        className="icon-btn opacity-0 group-hover:opacity-100"
        title={t("Delete chapter")}
        onClick={() => remove("chapters", chapter.id)}
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

/**
 * Advanced time keeping: a small clock on a chapter with the time you studied on it and your estimate.
 * Click it to set how long it takes to get the chapter ready, and the extra time to master it.
 */
const READY_CHOICES = [60, 120, 180, 300];
const MASTER_CHOICES = [30, 60, 90, 120];

function ChapterEstButton({ chapter }: { chapter: Chapter }) {
  const { update, sessions } = useData();
  const est = chapterEst(chapter);
  const studied = sessions.reduce((n, s) => (s.chapter_id === chapter.id ? n + s.minutes : n), 0);
  const label = est
    ? studied
      ? `${shortHours(studied)}/${shortHours(est)}`
      : shortHours(est)
    : studied
      ? shortHours(studied)
      : "";
  return (
    <Popover
      width={250}
      align="right"
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          title={
            est
              ? t("{formatMinutes} studied of about {formatMinutes2} (click to change)", {
                  formatMinutes: formatMinutes(studied),
                  formatMinutes2: formatMinutes(est),
                })
              : t("Set how long this chapter takes")
          }
          className={`flex shrink-0 items-center gap-0.5 rounded px-1 text-xs tabular-nums text-muted hover:bg-hover hover:text-text ${
            label || open ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          <Clock size={12} />
          {label}
        </button>
      )}
    >
      {() => (
        <div className="flex flex-col gap-3 p-2.5 text-xs">
          <div>
            <div className="mb-1 font-medium text-text">{t("Time to get it ready")}</div>
            <EstPicker
              compact
              choices={READY_CHOICES}
              value={chapter.est_ready}
              onChange={(v) => update("chapters", chapter.id, { est_ready: v })}
            />
          </div>
          <div>
            <div className="mb-1 font-medium text-text">
              {t("Extra time to master it")} <span className="font-normal text-muted">{t("optional")}</span>
            </div>
            <EstPicker
              compact
              choices={MASTER_CHOICES}
              value={chapter.est_master}
              onChange={(v) => update("chapters", chapter.id, { est_master: v })}
            />
          </div>
          <p className="border-t border-line pt-2 text-muted">
            {studied ? (
              <>
                <span className="font-medium text-text">{formatMinutes(studied)}</span>{" "}
                {t("studied so far{v}.", {
                  v: est ? t(", of about {formatMinutes}", { formatMinutes: formatMinutes(est) }) : "",
                })}
              </>
            ) : (
              t(
                "Time counts by itself when you start a timer on this chapter in My Day, or work on it in a study room.",
              )
            )}
          </p>
        </div>
      )}
    </Popover>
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
          placeholder={t("Add chapter…")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </div>
    </>
  );
}

export function CourseCard({ course, handle }: { course: Course; handle?: React.ReactNode }) {
  const { chapters, lessons, sessions, update, profile, setProfile } = useData();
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
          title={course.collapsed ? t("Expand") : t("Collapse")}
          aria-expanded={!course.collapsed}
          onClick={() => update("courses", course.id, { collapsed: !course.collapsed })}
        >
          <ChevronRight size={15} className={`transition-transform ${course.collapsed ? "" : "rotate-90"}`} />
        </button>
        <Icon value={course.icon} size={20} />
        <h3 className="min-w-0 flex-1 truncate font-semibold">{course.name}</h3>
        {withLessons && <BehindBadge course={course} />}
        {showing === "lessons" && lessonList.length > 0 && (
          <span className="text-xs text-muted" title={t("Lessons done / total")}>
            {lessonsDone}/{lessonList.length}
          </span>
        )}
        {showing === "chapters" && list.length > 0 && !advTime(profile) && (
          <span className="text-xs text-muted" title={t("Ready or mastered / total")}>
            {readyOrBetter}/{list.length}
            {mastered > 0 && ` · ${mastered}★`}
          </span>
        )}
        {showing === "chapters" && list.length > 0 && advTime(profile) && (
          <CardCount
            chapters={list}
            readyOrBetter={readyOrBetter}
            mastered={mastered}
            inTime={progressInTime(profile)}
            studied={studiedByChapter(sessions)}
            onSwitch={() => setProfile({ progress_unit: progressInTime(profile) ? "chapters" : "time" })}
          />
        )}
        {!course.collapsed && (
          <button
            className={`icon-btn ${course.note ? "text-text" : ""}`}
            title={course.note ? t("Show note") : t("Add a note")}
            onClick={() => setShowNote((s) => !s)}
          >
            <NotebookPen size={15} />
          </button>
        )}
      </div>
      {course.collapsed ? (
        list.length > 0 && (
          <MiniProgress
            chapters={list}
            time={progressInTime(profile) ? timeSplit(list, studiedByChapter(sessions)) : null}
          />
        )
      ) : (
        <>
          {showNote && (
            <textarea
              className="input mb-3 min-h-[80px] text-sm"
              placeholder={t("Notes for this course: exam info, links, reminders…")}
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
          {(["chapters", "lessons"] as const).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={showing === tab}
              onClick={() => setTab(tab)}
              className={`flex-1 rounded-md py-1 capitalize transition-colors ${
                showing === tab ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"
              }`}
            >
              {t(tab)}
            </button>
          ))}
          {/* Pin: always open this course on the list you're looking at. */}
          <button
            onClick={() => update("courses", course.id, { pin_tab: course.pin_tab === showing ? null : showing })}
            aria-pressed={course.pin_tab === showing}
            title={
              course.pin_tab === showing
                ? t("Pinned to {showing}. Click to follow the dashboard switch again", { showing: t(showing) })
                : t("Always open this course on {showing}", { showing: t(showing) })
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

/**
 * The chapter count in a course card's header, with advanced time keeping on: click it to switch between
 * chapters (3/8 · 1★) and estimated time (4h/12h), on every card and the progress widget at once.
 */
function CardCount({
  chapters,
  readyOrBetter,
  mastered,
  inTime,
  studied,
  onSwitch,
}: {
  chapters: Chapter[];
  readyOrBetter: number;
  mastered: number;
  inTime: boolean;
  studied: Map<string, number>;
  onSwitch: () => void;
}) {
  const tk = inTime ? timeSplit(chapters, studied) : null;
  const done = tk ? tk.mastered + tk.ready + tk.active : 0;
  return (
    <button
      onClick={onSwitch}
      className="rounded px-1 text-xs tabular-nums text-muted hover:bg-hover hover:text-text"
      title={
        tk
          ? t("About {formatMinutes} of {formatMinutes2} done{v}. Click to show chapters", {
              formatMinutes: formatMinutes(done),
              formatMinutes2: formatMinutes(tk.total),
              v: tk.missing
                ? tk.missing === 1
                  ? t(" (1 chapter has no estimate)")
                  : t(" ({missing} chapters have no estimate)", { missing: tk.missing })
                : "",
            })
          : t("Ready or mastered / total. Click to show estimated time")
      }
    >
      {tk ? (
        tk.total ? (
          <>
            <Clock size={11} className="mr-0.5 inline align-[-1px]" />
            {shortHours(done)}/{shortHours(tk.total)}
          </>
        ) : (
          <>
            <Clock size={11} className="mr-0.5 inline align-[-1px]" />–
          </>
        )
      ) : (
        <>
          {readyOrBetter}/{chapters.length}
          {mastered > 0 && ` · ${mastered}★`}
        </>
      )}
    </button>
  );
}

/**
 * A thin bar split by chapter status, shown on a folded course card. In time mode, by estimated time.
 * Fills from the left like the other progress bars: mastered first, to do last.
 */
function MiniProgress({ chapters, time }: { chapters: Chapter[]; time?: ReturnType<typeof timeSplit> | null }) {
  return (
    <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={t("Chapter progress")}>
      {[...CHAPTER_STATUSES].reverse().map((s) => {
        const n = time ? time[s.id] : chapters.filter((c) => c.status === s.id).length;
        return n ? (
          <div
            key={s.id}
            title={`${s.label}: ${time ? formatMinutes(n) : n}`}
            style={{ flexGrow: n, background: `var(--st-${s.id})` }}
            className="h-full first:rounded-l-full last:rounded-r-full"
          />
        ) : null;
      })}
    </div>
  );
}
