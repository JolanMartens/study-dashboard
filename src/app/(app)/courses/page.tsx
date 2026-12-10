"use client";

import { askConfirm, askText, askTyped, confirmDelete } from "@/components/Dialogs";
import { tracksLessons } from "@/lib/lessons";
import { useState } from "react";
import {
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { PERIODS, tagStyle } from "@/lib/constants";
import { parseCourseText } from "@/lib/importText";
import type { Course, Period, TagColor, Term, Year } from "@/lib/types";
import { parseIcon, recolorIcon } from "@/lib/icons";
import { ChapterLessonTabs } from "@/components/courses/CourseCard";
import { SortableList } from "@/components/Sortable";
import { ColorPicker, Field, InlineEdit, Modal } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";
import { Icon } from "@/components/Icon";

export default function CoursesPage() {
  const { years, activeTerm, addYear } = useData();
  const [yearId, setYearId] = useState<string | null>(activeTerm?.year_id ?? years[years.length - 1]?.id ?? null);
  const year = years.find((y) => y.id === yearId) ?? years[years.length - 1];
  const [importing, setImporting] = useState(false);

  const newYear = async () => {
    const last = years[years.length - 1]?.name.match(/(\d{4})/);
    const start = last ? Number(last[1]) + 1 : new Date().getFullYear();
    const name = await askText("Name of the new year", { initial: `${start}–${start + 1}`, ok: "Add year" });
    if (name?.trim()) addYear(name.trim());
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="page-title text-3xl font-bold">Courses</h1>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {years.map((y) => (
            <button
              key={y.id}
              onClick={() => setYearId(y.id)}
              className={`rounded-md px-3 py-1.5 text-sm ${y.id === year?.id ? "bg-hover font-semibold" : "text-muted hover:bg-hover"}`}
            >
              {y.name}
            </button>
          ))}
          <button className="btn ml-2 text-sm" onClick={newYear}>
            <Plus size={14} /> New year
          </button>
          {year && (
            <button
              className="btn text-sm"
              onClick={() => setImporting(true)}
              title="Add a course a friend shared"
              data-tour="import-courses"
            >
              <Download size={14} /> Import courses
            </button>
          )}
        </div>
      </div>
      {year ? <YearView year={year} /> : <p className="text-muted">Add a year to get started.</p>}
      {importing && year && <ImportModal yearId={year.id} onClose={() => setImporting(false)} />}
    </div>
  );
}

function YearView({ year }: { year: Year }) {
  const { terms, courses, update, remove, insert, reorder } = useData();
  const yearTerms = terms.filter((t) => t.year_id === year.id);
  const yearCourses = courses.filter((c) => c.year_id === year.id);
  const [editing, setEditing] = useState<Course | null>(null);
  const [creating, setCreating] = useState<Period | null>(null);

  const addResit = () => {
    insert("terms", {
      year_id: year.id,
      name: "Herexamens",
      kind: "custom",
      sort: nextSort(yearTerms),
    });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        {PERIODS.map((p) => {
          const list = yearCourses.filter((c) => c.period === p.id);
          return (
            <section key={p.id} className="mb-8">
              <div className="mb-2 flex items-center gap-2">
                <h2 className="font-semibold">{p.label}</h2>
                <span className="text-sm text-muted">{list.length}</span>
                {p.id === "year" && (
                  <span className="hidden text-xs text-muted sm:inline">· shows in both semesters</span>
                )}
                <button className="btn ml-auto py-1 text-xs" onClick={() => setCreating(p.id)} data-tour="add-course">
                  <Plus size={13} /> Add course
                </button>
              </div>
              {list.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">No courses yet.</p>
              ) : (
                <SortableList
                  items={list}
                  onReorder={(ids) => reorder("courses", ids)}
                  className="flex flex-col gap-2"
                  renderItem={(c, handle) => <CourseRow course={c} handle={handle} onEdit={() => setEditing(c)} />}
                />
              )}
            </section>
          );
        })}
      </div>

      <div>
        <div className="card p-4">
          <div className="mb-3 flex items-center gap-2">
            <CalendarRange size={16} className="text-muted" />
            <h2 className="font-semibold">Semesters &amp; periods</h2>
          </div>
          <p className="mb-3 text-xs text-muted">
            The dates drive the countdown widget. Add a resit period (herexamens) and pick which courses it contains.
          </p>
          {yearTerms.map((t) => (
            <TermEditor key={t.id} term={t} yearCourses={yearCourses} />
          ))}
          <button className="btn mt-2 w-full justify-center text-sm" onClick={addResit}>
            <Plus size={14} /> Add resit period
          </button>
        </div>
        <div className="mt-4 flex items-center gap-2 px-1 text-sm">
          <span className="text-muted">Year name:</span>
          <InlineEdit value={year.name} onSave={(name) => update("years", year.id, { name })} className="font-medium" />
          <button
            className="icon-btn ml-auto"
            title="Delete year"
            onClick={async () => {
              // Three steps on purpose: a year holds a lot, so it should never go by accident.
              if (!(await confirmDelete(year.name, "This also deletes all its semesters, courses and chapters.")))
                return;
              if (
                !(await askConfirm(`Are you really sure?`, {
                  body: `Everything in ${year.name} will be gone for good.`,
                  ok: "Yes, I'm sure",
                  danger: true,
                }))
              )
                return;
              if (
                await askTyped(`Type "${year.name}" to delete it`, year.name, {
                  body: "Type the name of the year exactly as it is shown. Pasting is turned off.",
                  ok: "Delete year",
                })
              )
                remove("years", year.id);
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {editing && <CourseModal course={editing} onClose={() => setEditing(null)} />}
      {creating && <CourseModal yearId={year.id} period={creating} onClose={() => setCreating(null)} />}
    </div>
  );
}

function CourseRow({ course, handle, onEdit }: { course: Course; handle: React.ReactNode; onEdit: () => void }) {
  const { chapters, lessons, profile } = useData();
  const [open, setOpen] = useState(false);
  const list = chapters.filter((c) => c.course_id === course.id);
  const withLessons = tracksLessons(course, profile);
  const lessonCount = lessons.filter((l) => l.course_id === course.id).length;
  const counts = { todo: 0, active: 0, ready: 0, mastered: 0 };
  list.forEach((c) => counts[c.status]++);

  return (
    <div className="card">
      <div className="flex items-center gap-2 p-3">
        {handle}
        <button
          className="icon-btn"
          onClick={() => setOpen((o) => !o)}
          aria-label={withLessons ? "Show chapters and lessons" : "Show chapters"}
        >
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <Icon value={course.icon} size={20} />
        <span className="min-w-0 flex-1 truncate font-medium">{course.name}</span>
        <span className="tag" style={tagStyle(course.color)}>
          {list.length} {list.length === 1 ? "chapter" : "chapters"}
        </span>
        {withLessons && (
          <span className="tag" style={tagStyle(course.color)}>
            {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
          </span>
        )}
        <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-hover sm:flex">
          {(["mastered", "ready", "active", "todo"] as const).map((s) =>
            counts[s] ? <div key={s} style={{ flexGrow: counts[s], background: `var(--st-${s})` }} /> : null,
          )}
        </div>
        <button className="icon-btn" onClick={onEdit} title="Edit course">
          <Pencil size={14} />
        </button>
      </div>
      {open && (
        <div className="border-t border-line p-3">
          <ChapterLessonTabs course={course} />
        </div>
      )}
    </div>
  );
}

function TermEditor({ term, yearCourses }: { term: Term; yearCourses: Course[] }) {
  const { update, remove, setTermCourses } = useData();
  const selected = new Set(term.course_ids ?? []);
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTermCourses(term.id, [...next]);
  };

  return (
    <div className="mb-3 rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center gap-2">
        <InlineEdit
          value={term.name}
          onSave={(name) => update("terms", term.id, { name })}
          className="text-sm font-medium"
        />
        {term.kind === "custom" && (
          <button
            className="icon-btn ml-auto"
            title="Delete period"
            onClick={() => confirmDelete(term.name).then((ok) => ok && remove("terms", term.id))}
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          First day
          <input
            type="date"
            className="input mt-0.5 py-1 text-xs"
            value={term.start_date ?? ""}
            onChange={(e) => update("terms", term.id, { start_date: e.target.value || null })}
          />
        </label>
        <label className="text-xs text-muted">
          Last day
          <input
            type="date"
            className="input mt-0.5 py-1 text-xs"
            value={term.end_date ?? ""}
            onChange={(e) => update("terms", term.id, { end_date: e.target.value || null })}
          />
        </label>
      </div>
      {term.kind === "custom" && (
        <div className="mt-2">
          <div className="mb-1 text-xs text-muted">Courses in this period</div>
          {yearCourses.length === 0 && <p className="text-xs text-muted">Add courses first.</p>}
          {yearCourses.map((c) => (
            <label key={c.id} className="flex items-center gap-2 py-0.5 text-sm">
              <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
              <Icon value={c.icon} size={14} /> {c.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function CourseModal({
  course,
  yearId,
  period,
  onClose,
}: {
  course?: Course;
  yearId?: string;
  period?: Period;
  onClose: () => void;
}) {
  const { insert, update, remove, courses, chapters, lessons, profile } = useData();
  const existing = course ? chapters.filter((ch) => ch.course_id === course.id) : [];
  const [name, setName] = useState(course?.name ?? "");
  const [icon, setIcon] = useState(course?.icon ?? "📘");
  // One color for the course and its icon. An icon that already has its own color keeps it.
  const [color, setColor] = useState<TagColor>(() => {
    const p = parseIcon(course?.icon);
    if ((p.kind === "lucide" || p.kind === "tabler") && p.color !== "default") return p.color;
    return course?.color ?? "blue";
  });
  const finalIcon = recolorIcon(icon, color);
  const [p, setP] = useState<Period>(course?.period ?? period ?? "s1");
  const [note, setNote] = useState(course?.note ?? "");
  const [chaptersText, setChaptersText] = useState("");
  const [lessonsText, setLessonsText] = useState("");
  const [track, setTrack] = useState(course ? tracksLessons(course, profile) : !!profile?.lessons_default);
  const existingLessons = course ? lessons.filter((l) => l.course_id === course.id) : [];
  const addLessons = (courseId: string) =>
    lessonsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((title, i) =>
        insert("lessons", {
          course_id: courseId,
          title,
          status: "todo",
          date: null,
          sort: existingLessons.reduce((m, l) => Math.max(m, l.sort), 0) + i + 1,
        }),
      );

  const addChapters = (courseId: string, start: number) =>
    chaptersText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((title, i) =>
        insert("chapters", {
          course_id: courseId,
          title,
          status: "todo",
          sort: start + i + 1,
        }),
      );

  const save = () => {
    if (!name.trim()) return;
    if (course) {
      addChapters(
        course.id,
        existing.reduce((m, ch) => Math.max(m, ch.sort ?? 0), 0),
      );
      update("courses", course.id, {
        name: name.trim(),
        icon: finalIcon,
        color,
        period: p,
        note,
        track_lessons: track === !!profile?.lessons_default ? null : track,
      });
      if (track) addLessons(course.id);
    } else {
      const c = insert("courses", {
        year_id: yearId!,
        name: name.trim(),
        icon: finalIcon,
        color,
        period: p,
        note,
        track_lessons: track === !!profile?.lessons_default ? null : track,
        sort: nextSort(courses),
      });
      if (track) addLessons(c.id);
      addChapters(c.id, 0);
    }
    onClose();
  };

  return (
    <Modal title={course ? "Edit course" : "New course"} onClose={onClose}>
      <div className="mb-3 flex gap-2">
        <IconPicker value={finalIcon} onChange={setIcon} fixedColor={color} />
        <input
          className="input"
          autoFocus
          placeholder="Course name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
      </div>
      <Field label="When">
        <div className="flex gap-1">
          {PERIODS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setP(x.id)}
              className={`rounded-md border px-3 py-1 text-sm ${p === x.id ? "border-accent bg-hover font-medium" : "border-line"}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Color (also colors the icon)">
        <ColorPicker value={color} onChange={setColor} />
      </Field>
      <Field
        label={
          course
            ? `Add chapters (one per line, added after the ${existing.length} you have)`
            : "Chapters (one per line, optional)"
        }
      >
        <textarea
          className="input min-h-[100px] text-sm"
          placeholder={
            course
              ? `Chapter ${existing.length + 1}: …\nChapter ${existing.length + 2}: …`
              : "Chapter 1: Introduction\nChapter 2: …"
          }
          value={chaptersText}
          onChange={(e) => setChaptersText(e.target.value)}
        />
      </Field>
      <label className="mb-2 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" checked={track} onChange={(e) => setTrack(e.target.checked)} />
        <span>
          Track lessons too
          <span className="block text-xs text-muted">
            Keep up with each lesson during the year, next to the chapters you plan for the exam.
          </span>
        </span>
      </label>
      {track && (
        <Field
          label={
            course
              ? `Add lessons (one per line${existingLessons.length ? `, after the ${existingLessons.length} you have` : ""})`
              : "Lessons (one per line, optional)"
          }
        >
          <textarea
            className="input min-h-[80px] text-sm"
            placeholder={`Lesson ${existingLessons.length + 1}: …\nLesson ${existingLessons.length + 2}: …`}
            value={lessonsText}
            onChange={(e) => setLessonsText(e.target.value)}
          />
        </Field>
      )}
      <Field label="Note">
        <textarea className="input min-h-[70px] text-sm" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="mt-4 flex items-center gap-2">
        {course && <ShareButton courseId={course.id} />}
        {course && (
          <button
            className="btn text-danger"
            onClick={async () => {
              if (await confirmDelete(course.name, "This also deletes its chapters.")) {
                remove("courses", course.id);
                onClose();
              }
            }}
          >
            <Trash2 size={14} /> Delete
          </button>
        )}
        <button className="btn ml-auto" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!name.trim()}>
          {course ? "Save" : "Add course"}
        </button>
      </div>
    </Modal>
  );
}

/** Creates a share code for a course (name, icon, color, chapters and lessons; not your progress). */
function ShareButton({ courseId }: { courseId: string }) {
  const { shareCourse, courses } = useData();
  const existing = courses.find((c) => c.id === courseId)?.share_code ?? null;
  const [made, setCode] = useState<string | null>(null);
  const code = made;
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (code) {
    return (
      <button
        className="btn font-mono"
        title="Copy code. Friends get a copy of the course as it was when you first shared it, not later changes."
        onClick={() => {
          navigator.clipboard?.writeText(code);
          setCopied(true);
        }}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />} {code}
      </button>
    );
  }
  return (
    <button
      className="btn"
      disabled={busy}
      title={
        err ??
        (existing
          ? "Show this course's share code"
          : "Get a code so a friend can add a copy of this course with its chapters and lessons")
      }
      onClick={async () => {
        setBusy(true);
        try {
          setCode(await shareCourse(courseId));
        } catch (e) {
          setErr(e instanceof Error ? e.message : "Could not share");
        }
        setBusy(false);
      }}
    >
      <Share2 size={14} /> {busy ? "Sharing…" : err ? "Try again" : "Share"}
    </button>
  );
}

const EXAMPLE = `Complex Digitaal Ontwerp | cpu | blue
- Topic 1: Complex digitaal ontwerp concepten
- [active] Topic 2: Design flow en intro tot VHDL
- [ready] Topic 3: Platformen`;

function ImportModal({ yearId, onClose }: { yearId: string; onClose: () => void }) {
  const { importSharedCourse, importCourses } = useData();
  const [tab, setTab] = useState<"code" | "list">("code");
  const [code, setCode] = useState("");
  const [text, setText] = useState("");
  const [period, setPeriod] = useState<Period>("s1");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const parsed = tab === "list" ? parseCourseText(text) : [];
  const chapterCount = parsed.reduce((a, c) => a + c.chapters.length, 0);

  const go = async () => {
    setMsg(null);
    if (tab === "list") {
      if (!parsed.length) return;
      const { added, skipped } = importCourses(parsed, yearId, period);
      setMsg(
        [
          added.length
            ? `Added ${added.length} ${added.length === 1 ? "course" : "courses"}: ${added.join(", ")}.`
            : "",
          skipped.length ? `Already there, missing chapters added: ${skipped.join(", ")}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (added.length) setText("");
      return;
    }
    if (!code.trim()) return;
    setBusy(true);
    try {
      const r = await importSharedCourse(code, yearId, period);
      const parts = [
        `${r.chapters} chapter${r.chapters === 1 ? "" : "s"}`,
        ...(r.lessons ? [`${r.lessons} lesson${r.lessons === 1 ? "" : "s"}`] : []),
      ];
      setMsg(`Added "${r.name}" with ${parts.join(" and ")}.`);
      setCode("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  return (
    <Modal title="Import courses" onClose={onClose} width={tab === "list" ? 560 : 420}>
      <div className="mb-3 flex gap-1 border-b border-line">
        {(
          [
            ["code", "Share code"],
            ["list", "Paste a list"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setMsg(null);
            }}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === id ? "border-accent font-medium" : "border-transparent text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "code" ? (
        <>
          <p className="mb-3 text-sm text-muted">
            Ask a friend to open the course on their Courses page and click Share. Paste the code here and you get the
            same course with its chapters and lessons, with your own progress.
          </p>
          <Field label="Share code">
            <input
              className="input font-mono uppercase"
              placeholder="ABC123"
              value={code}
              autoFocus
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
            />
          </Field>
        </>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">
            One course per line, with its chapters below it starting with a dash. Put [active], [ready] or [mastered] in
            front of a chapter to set its status. After the course name you can add an icon and a color.
          </p>
          <textarea
            className="input mb-1 h-56 font-mono text-xs"
            placeholder={EXAMPLE}
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
          />
          <p className="mb-3 text-xs text-muted">
            {parsed.length
              ? `${parsed.length} ${parsed.length === 1 ? "course" : "courses"}, ${chapterCount} chapters found.`
              : "Nothing found yet."}
          </p>
        </>
      )}
      <Field label="Add to">
        <div className="flex gap-1">
          {PERIODS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setPeriod(x.id)}
              className={`rounded-md border px-3 py-1 text-sm ${period === x.id ? "border-accent bg-hover font-medium" : "border-line"}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </Field>
      {msg && <p className="mb-2 text-sm">{msg}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          Close
        </button>
        <button
          className="btn btn-primary"
          onClick={go}
          disabled={busy || (tab === "code" ? !code.trim() : !parsed.length)}
        >
          {busy ? "Importing…" : "Import"}
        </button>
      </div>
    </Modal>
  );
}
