"use client";

/** Courses on phones: a card per course, and a screen for each one with its chapters, lessons and note. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { confetti } from "@/lib/confetti";
import { CHAPTER_STATUSES, NEXT_CHAPTER_STATUS, tagBg, tagFg } from "@/lib/constants";
import { chapterEst, studiedByChapter } from "@/lib/chapterTime";
import { daysUntil, todayISO } from "@/lib/dates";
import {
  LESSON_STATUSES,
  NEXT_LESSON_STATUS,
  formatLessonDate,
  isBehind,
  lessonISO,
  toMMDD,
  tracksLessons,
  useCourseTab,
} from "@/lib/lessons";
import { formatMinutes } from "@/lib/stats";
import type { Chapter, ChapterStatus, Course, Lesson, LessonStatus } from "@/lib/types";
import { BehindBadge } from "../courses/Lessons";
import { confirmDelete } from "../Dialogs";
import { PlayButton } from "../focus/PlayButton";
import { Icon } from "../Icon";
import { EstPicker } from "../planner/SportDialog";
import { TermSelector } from "../TermSelector";
import { Modal } from "../ui";
import {
  AppHeader,
  AppScreen,
  HeaderButton,
  RowCard,
  SheetTitle,
  Segments,
  ScreenLink,
  closeScreen,
  openScreen,
  useHash,
} from "./kit";
import { t } from "@/lib/i18n";

const STATUS_ORDER = [...CHAPTER_STATUSES].reverse();

function StatusBar({ chapters, className = "h-2" }: { chapters: Chapter[]; className?: string }) {
  return (
    <div className={`flex gap-0.5 overflow-hidden rounded-full bg-hover ${className}`}>
      {STATUS_ORDER.map((s) => {
        const n = chapters.filter((c) => c.status === s.id).length;
        // What's still to do is the empty part of the bar.
        return n ? (
          <div key={s.id} style={{ flexGrow: n, background: s.id === "todo" ? undefined : `var(--st-${s.id})` }} />
        ) : null;
      })}
    </div>
  );
}

const isReady = (c: Chapter) => c.status === "ready" || c.status === "mastered";

/** "9 days until the exam" for a course's next exam. */
function useNextExam(courseId: string) {
  const { exams } = useData();
  const today = todayISO();
  const e = exams
    .filter((x) => x.course_id === courseId && x.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!e) return null;
  const n = daysUntil(e.date);
  return n === 0 ? t("Exam today") : n === 1 ? t("Exam tomorrow") : t("Exam in {n} days", { n });
}

function CourseTile({ course }: { course: Course }) {
  const { chapters, lessons, profile } = useData();
  const list = chapters.filter((c) => c.course_id === course.id);
  const exam = useNextExam(course.id);
  const own = lessons.filter((l) => l.course_id === course.id);
  const text = list.length
    ? t("{done} of {total} ready", { done: list.filter(isReady).length, total: list.length })
    : own.length
      ? t("{done} of {total} lessons done", {
          done: own.filter((l) => l.status === "done" || l.status === "reviewed").length,
          total: own.length,
        })
      : t("No chapters yet");
  return (
    <ScreenLink id={`course-${course.id}`} className="card press block p-4">
      <div className="flex items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
          style={{ background: tagBg(course.color), color: tagFg(course.color) }}
        >
          <Icon value={course.icon} size={21} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="app-title line-clamp-2 leading-snug font-semibold">{course.name}</span>
          <span className="block truncate text-xs text-muted">{[text, exam].filter(Boolean).join(" · ")}</span>
        </span>
        {tracksLessons(course, profile) && <BehindBadge course={course} />}
        <ChevronRight size={17} className="shrink-0 text-muted opacity-60" />
      </div>
      {list.length > 0 && <StatusBar chapters={list} className="mt-3.5 h-1.5" />}
    </ScreenLink>
  );
}

export function MobileCourses({
  manage,
  onEdit,
  onAdd,
}: {
  /** Years, semesters and importing: the full Courses page, on its own screen. */
  manage: React.ReactNode;
  onEdit: (c: Course) => void;
  onAdd: () => void;
}) {
  const { courses, coursesForTerm, activeTerm } = useData();
  const hash = useHash();
  const list = coursesForTerm(activeTerm);
  const course = hash.startsWith("course-") ? courses.find((c) => c.id === hash.slice(7)) : undefined;
  return (
    <div>
      <AppHeader title={t("Courses")}>
        <HeaderButton label={t("Years, semesters and order")} onClick={() => openScreen("manage")}>
          <Settings2 size={17} />
        </HeaderButton>
        <HeaderButton label={t("Add course")} onClick={onAdd} data-tour="add-course">
          <Plus size={19} />
        </HeaderButton>
      </AppHeader>
      <div className="mb-3">
        <TermSelector />
      </div>
      {list.length ? (
        <div className="flex flex-col gap-2.5">
          {list.map((c) => (
            <CourseTile key={c.id} course={c} />
          ))}
        </div>
      ) : (
        <div className="card px-6 py-8 text-center">
          <p className="app-title text-lg font-semibold">{t("No courses yet.")}</p>
          <p className="mt-1 mb-5 text-sm text-muted">{t("Add your courses to track chapters and plan your exams.")}</p>
          <button className="btn btn-primary w-full justify-center" onClick={onAdd}>
            <Plus size={15} /> {t("Add course")}
          </button>
          <ScreenLink id="manage" className="btn mt-2 w-full justify-center" data-tour="import-courses">
            {t("Import courses")}
          </ScreenLink>
        </div>
      )}
      {course && <CourseScreen key={course.id} course={course} onEdit={() => onEdit(course)} />}
      {hash === "manage" && (
        <AppScreen label={t("Manage courses")}>
          <AppHeader title={t("Manage courses")} back={closeScreen} />
          {manage}
        </AppScreen>
      )}
    </div>
  );
}

function CourseScreen({ course, onEdit }: { course: Course; onEdit: () => void }) {
  const { chapters, lessons, sessions, profile, update } = useData();
  const withLessons = tracksLessons(course, profile);
  const [tab, setTab] = useCourseTab(profile, course);
  const [view, setView] = useState<"note" | null>(null);
  const list = chapters.filter((c) => c.course_id === course.id);
  const own = lessons.filter((l) => l.course_id === course.id);
  const exam = useNextExam(course.id);
  const studied = sessions.reduce((n, s) => (s.course_id === course.id ? n + s.minutes : n), 0);
  const showing = view ?? (withLessons ? tab : "chapters");
  return (
    <AppScreen label={course.name}>
      <AppHeader
        back={closeScreen}
        title={
          <span className="flex items-center gap-2">
            <Icon value={course.icon} size={21} className="shrink-0" />
            <span className="truncate">{course.name}</span>
          </span>
        }
      >
        <HeaderButton label={t("Edit course")} onClick={onEdit}>
          <Pencil size={16} />
        </HeaderButton>
      </AppHeader>

      <div className="card mb-4 p-4">
        <div className="flex items-end justify-between">
          <div>
            <span className="app-title text-3xl leading-none font-bold tabular-nums">
              {list.filter(isReady).length}
            </span>
            <span className="text-muted">/{list.length}</span>
            <span className="ml-1.5 text-sm text-muted">{t("chapters ready")}</span>
          </div>
          <PlayButton link={{ itemId: course.id, courseId: course.id, label: course.name }} />
        </div>
        <StatusBar chapters={list} className="mt-3 h-2.5" />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {STATUS_ORDER.map((s) => {
            const n = list.filter((c) => c.status === s.id).length;
            return n ? (
              <span key={s.id} className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: s.id === "todo" ? "var(--line)" : `var(--st-${s.id})` }}
                />
                {n} {s.label}
              </span>
            ) : null;
          })}
        </div>
        {(exam || studied > 0) && (
          <div className="mt-3 flex justify-between border-t border-line pt-3 text-sm">
            <span className="font-medium">{exam}</span>
            {studied > 0 && (
              <span className="text-muted">
                {t("{formatMinutes} studied", { formatMinutes: formatMinutes(studied) })}
              </span>
            )}
          </div>
        )}
      </div>

      <Segments<"chapters" | "lessons" | "note">
        value={showing}
        onChange={(v) => {
          setView(v === "note" ? v : null);
          if (v !== "note") setTab(v);
        }}
        options={[
          ["chapters", t("Chapters")],
          ...(withLessons ? ([["lessons", t("Lessons")]] as const) : []),
          ["note", t("Note")],
        ]}
      />
      {showing === "chapters" && <Chapters course={course} list={list} />}
      {showing === "lessons" && <LessonsTab course={course} list={own} />}
      {showing === "note" && (
        <textarea
          className="card field-sizing-content min-h-40 w-full p-4 outline-none"
          placeholder={t("Notes for this course: exam info, links, reminders…")}
          defaultValue={course.note}
          onBlur={(e) => e.target.value !== course.note && update("courses", course.id, { note: e.target.value })}
        />
      )}
    </AppScreen>
  );
}

function StatusPill({
  palette,
  label,
  onClick,
}: {
  palette: string;
  label: string;
  onClick: (el: HTMLElement) => void;
}) {
  return (
    <button
      className="press relative min-w-19 shrink-0 rounded-full px-3 py-1.5 text-center text-xs font-semibold after:absolute after:-inset-2"
      style={{
        background: `color-mix(in srgb, var(--st-${palette}) 18%, transparent)`,
        color: `var(--st-${palette}-fg)`,
      }}
      title={t("Tap for the next status")}
      onClick={(e) => onClick(e.currentTarget)}
    >
      {label}
    </button>
  );
}

function useChapterStatus() {
  const { update } = useData();
  return (c: Chapter, status: ChapterStatus, el: HTMLElement) => {
    update("chapters", c.id, { status, status_at: new Date().toISOString() });
    if (status !== "ready" && status !== "mastered") return;
    const r = el.getBoundingClientRect();
    confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, status === "mastered" ? "big" : "small");
  };
}

function AddRow({
  placeholder,
  onAdd,
  allowEmpty,
}: {
  placeholder: string;
  onAdd: (title: string) => void;
  allowEmpty?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const ready = allowEmpty || !!draft.trim();
  const add = () => {
    if (!ready) return;
    onAdd(draft.trim());
    setDraft("");
  };
  return (
    <div className="flex items-center gap-2 py-1.5 pr-2 pl-4">
      <input
        className="min-w-0 flex-1 bg-transparent py-1.5 outline-none placeholder:text-muted"
        placeholder={placeholder}
        value={draft}
        enterKeyHint="done"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
      />
      <button
        className={`press flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ready ? "bg-accent text-accent-fg" : "bg-hover text-muted"}`}
        onClick={add}
        disabled={!ready}
        aria-label={t("Add")}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

function Chapters({ course, list }: { course: Course; list: Chapter[] }) {
  const { insert, sessions } = useData();
  const setStatus = useChapterStatus();
  const [open, setOpen] = useState<string | null>(null);
  const studied = studiedByChapter(sessions);
  const shown = list.find((c) => c.id === open);
  return (
    <>
      <RowCard>
        {list.map((c) => {
          const time = studied.get(c.id) ?? 0;
          const est = chapterEst(c);
          return (
            <div key={c.id} className="flex items-center gap-3 pr-3.5">
              <button className="min-w-0 flex-1 py-3 pl-4 text-left" onClick={() => setOpen(c.id)}>
                <span className="line-clamp-2 leading-snug font-medium">{c.title}</span>
                {(time > 0 || est > 0) && (
                  <span className="block text-xs text-muted">
                    {time > 0 && est > 0
                      ? t("{a} of about {b}", { a: formatMinutes(time), b: formatMinutes(est) })
                      : time > 0
                        ? formatMinutes(time)
                        : t("About {time}", { time: formatMinutes(est) })}
                  </span>
                )}
              </button>
              <StatusPill
                palette={c.status}
                label={CHAPTER_STATUSES.find((s) => s.id === c.status)!.label}
                onClick={(el) => setStatus(c, NEXT_CHAPTER_STATUS[c.status], el)}
              />
            </div>
          );
        })}
        <AddRow
          placeholder={t("Add chapter…")}
          onAdd={(title) => insert("chapters", { course_id: course.id, title, status: "todo", sort: nextSort(list) })}
        />
      </RowCard>
      {shown && <ChapterSheet course={course} chapter={shown} list={list} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The four statuses next to each other, tap one to pick it. */
function StatusPick<T extends string>({
  options,
  value,
  onPick,
}: {
  options: { id: T; label: string; palette: string }[];
  value: T;
  onPick: (id: T, el: HTMLElement) => void;
}) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {options.map((s) => {
        const on = s.id === value;
        return (
          <button
            key={s.id}
            aria-pressed={on}
            onClick={(e) => !on && onPick(s.id, e.currentTarget)}
            className={`press flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-left font-medium ${on ? "" : "bg-hover text-muted"}`}
            style={
              on
                ? {
                    background: `color-mix(in srgb, var(--st-${s.palette}) 18%, transparent)`,
                    color: `var(--st-${s.palette}-fg)`,
                  }
                : undefined
            }
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--st-${s.palette})` }} />
            <span className="flex-1">{s.label}</span>
            {on && <Check size={16} />}
          </button>
        );
      })}
    </div>
  );
}

/** Up, down and delete, at the bottom of a chapter or lesson. */
function RowTools({
  ids,
  id,
  onMove,
  onDelete,
}: {
  ids: string[];
  id: string;
  onMove: (ids: string[]) => void;
  onDelete: () => void;
}) {
  const at = ids.indexOf(id);
  const move = (dir: -1 | 1) => {
    const next = [...ids];
    [next[at], next[at + dir]] = [next[at + dir], next[at]];
    onMove(next);
  };
  return (
    <div className="mt-6 flex gap-2">
      <button className="btn flex-1 justify-center" disabled={at <= 0} onClick={() => move(-1)}>
        <ArrowUp size={15} /> {t("Up")}
      </button>
      <button className="btn flex-1 justify-center" disabled={at >= ids.length - 1} onClick={() => move(1)}>
        <ArrowDown size={15} /> {t("Down")}
      </button>
      <button className="btn flex-1 justify-center text-danger" onClick={onDelete}>
        <Trash2 size={15} /> {t("Delete")}
      </button>
    </div>
  );
}

const label = "mt-5 mb-2 text-xs font-semibold text-muted";

function ChapterSheet({
  course,
  chapter,
  list,
  onClose,
}: {
  course: Course;
  chapter: Chapter;
  list: Chapter[];
  onClose: () => void;
}) {
  const { update, remove, reorder } = useData();
  const setStatus = useChapterStatus();
  return (
    <Modal
      label={t("Chapter")}
      title={
        <SheetTitle
          value={chapter.title}
          label={t("Chapter")}
          onSave={(title) => update("chapters", chapter.id, { title })}
        />
      }
      onClose={onClose}
    >
      <StatusPick<ChapterStatus>
        value={chapter.status}
        options={CHAPTER_STATUSES.map((s) => ({ id: s.id, label: s.label, palette: s.id }))}
        onPick={(s, el) => setStatus(chapter, s, el)}
      />
      <div className={label}>{t("Time to get it ready")}</div>
      <EstPicker
        choices={[60, 120, 180, 300]}
        value={chapter.est_ready}
        onChange={(v) => update("chapters", chapter.id, { est_ready: v })}
      />
      <div className="mt-5 flex items-center justify-between rounded-2xl bg-hover px-4 py-2 text-sm font-medium">
        {t("Study on this now")}
        <PlayButton
          link={{
            itemId: chapter.id,
            courseId: course.id,
            chapterId: chapter.id,
            label: `${course.name} · ${chapter.title}`,
          }}
        />
      </div>
      <RowTools
        ids={list.map((c) => c.id)}
        id={chapter.id}
        onMove={(ids) => reorder("chapters", ids)}
        onDelete={async () => {
          if (!(await confirmDelete(chapter.title))) return;
          remove("chapters", chapter.id);
          onClose();
        }}
      />
    </Modal>
  );
}

function LessonsTab({ course, list }: { course: Course; list: Lesson[] }) {
  const { insert, update } = useData();
  const [open, setOpen] = useState<string | null>(null);
  const shown = list.find((l) => l.id === open);
  return (
    <>
      <RowCard>
        {list.map((l) => {
          const s = LESSON_STATUSES.find((x) => x.id === l.status)!;
          const behind = isBehind(l);
          return (
            <div key={l.id} className="flex items-center gap-3 pr-3.5">
              <button className="min-w-0 flex-1 py-3 pl-4 text-left" onClick={() => setOpen(l.id)}>
                <span className="line-clamp-2 leading-snug font-medium">{l.title}</span>
                {l.date && (
                  <span className={`block text-xs ${behind ? "font-semibold text-[var(--st-todo-fg)]" : "text-muted"}`}>
                    {formatLessonDate(l.date)}
                  </span>
                )}
              </button>
              <StatusPill
                palette={s.palette}
                label={s.label}
                onClick={() => setLesson(update, l, NEXT_LESSON_STATUS[l.status])}
              />
            </div>
          );
        })}
        <AddRow
          allowEmpty
          placeholder={t("Lesson {v}", { v: list.length + 1 })}
          onAdd={(title) =>
            insert("lessons", {
              course_id: course.id,
              title: title || t("Lesson {v}", { v: list.length + 1 }),
              status: "todo",
              date: null,
              sort: nextSort(list),
            })
          }
        />
      </RowCard>
      {shown && <LessonSheet lesson={shown} list={list} onClose={() => setOpen(null)} />}
    </>
  );
}

const setLesson = (update: ReturnType<typeof useData>["update"], l: Lesson, status: LessonStatus) =>
  update("lessons", l.id, { status, ...(status !== "todo" && { status_at: new Date().toISOString() }) });

function LessonSheet({ lesson, list, onClose }: { lesson: Lesson; list: Lesson[]; onClose: () => void }) {
  const { chapters, update, remove, reorder } = useData();
  const own = chapters.filter((c) => c.course_id === lesson.course_id);
  const ids = lesson.chapter_ids ?? [];
  return (
    <Modal
      label={t("Lesson")}
      title={
        <SheetTitle
          value={lesson.title}
          label={t("Lesson")}
          onSave={(title) => update("lessons", lesson.id, { title })}
        />
      }
      onClose={onClose}
    >
      <StatusPick<LessonStatus>
        value={lesson.status}
        options={LESSON_STATUSES}
        onPick={(s) => setLesson(update, lesson, s)}
      />
      <label className="mt-5 flex items-center justify-between gap-4 font-medium">
        {t("Date")}
        <input
          type="date"
          className="input w-auto"
          value={lesson.date ? lessonISO(lesson.date) : ""}
          onChange={(e) => update("lessons", lesson.id, { date: e.target.value ? toMMDD(e.target.value) : null })}
        />
      </label>
      {own.length > 0 && (
        <>
          <div className={label}>{t("Chapters this lesson covers")}</div>
          <div className="divide-y divide-line rounded-2xl bg-hover px-4">
            {own.map((c) => {
              const on = ids.includes(c.id);
              return (
                <label key={c.id} className="flex items-center gap-3 py-2.5">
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
        </>
      )}
      <RowTools
        ids={list.map((l) => l.id)}
        id={lesson.id}
        onMove={(next) => reorder("lessons", next)}
        onDelete={async () => {
          if (!(await confirmDelete(lesson.title))) return;
          remove("lessons", lesson.id);
          onClose();
        }}
      />
    </Modal>
  );
}
