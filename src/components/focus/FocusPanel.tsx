"use client";

/** The part under the timeline in focus mode. You pick what goes there: sounds, Spotify, your courses or nothing. */
import { useState } from "react";
import { createPortal } from "react-dom";
import { AudioLines, BookOpen, Check, ChevronDown, ChevronRight, Music, Pencil, Play, Plus } from "lucide-react";
import { useData } from "@/lib/data";
import { CHAPTER_STATUSES } from "@/lib/constants";
import type { ChapterStatus, Course, Profile, Widget, WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";
import { Icon } from "../Icon";
import { MenuItem, Modal, Popover } from "../ui";
import { SpotifyEditor, SpotifyWidget } from "../widgets/InfoWidgets";
import { AmbientMixer } from "./Ambient";
import { useTimer } from "./TimerProvider";

type PanelId = NonNullable<Profile["focus_panel"]>;
const PANELS: { id: Exclude<PanelId, "none">; label: string; icon: React.ElementType }[] = [
  { id: "sounds", label: t("Sounds"), icon: AudioLines },
  { id: "spotify", label: t("Spotify"), icon: Music },
  { id: "courses", label: t("Courses"), icon: BookOpen },
];

export function FocusPanel() {
  const { profile, setProfile } = useData();
  const current = PANELS.find((p) => p.id === (profile?.focus_panel ?? "sounds"));
  const menu = (close: () => void) =>
    [...PANELS, { id: "none" as const, label: t("Nothing"), icon: null }].map(({ id, label, icon: I }) => (
      <MenuItem
        key={id}
        active={(current?.id ?? "none") === id}
        onClick={() => {
          setProfile({ focus_panel: id });
          close();
        }}
      >
        {I ? <I size={14} /> : <span className="w-3.5" />}
        <span className="flex-1">{label}</span>
        {(current?.id ?? "none") === id && <Check size={14} className="text-accent" />}
      </MenuItem>
    ));

  if (!current)
    return (
      <Popover
        width={200}
        className="self-start"
        trigger={({ toggle }) => (
          <button
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted hover:bg-hover hover:text-text"
            onClick={toggle}
          >
            <Plus size={13} /> {t("Show sounds, Spotify or your courses here")}
          </button>
        )}
      >
        {menu}
      </Popover>
    );

  return (
    <section>
      <Popover
        width={200}
        className="mb-2 inline-block"
        trigger={({ toggle, open }) => (
          <button
            className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold hover:bg-hover ${open ? "bg-hover" : ""}`}
            onClick={toggle}
            aria-expanded={open}
            title={t("Choose what to show here")}
          >
            <current.icon size={15} /> {current.label}
            <ChevronDown size={14} className="text-muted" />
          </button>
        )}
      >
        {menu}
      </Popover>
      {current.id === "sounds" ? (
        <div className="card p-4">
          <AmbientMixer />
        </div>
      ) : current.id === "spotify" ? (
        <SpotifyPanel />
      ) : (
        <CoursesPanel />
      )}
    </section>
  );
}

/**
 * Your Spotify widget from the dashboard or My Day, so what's playing there simply goes on here. Without one, you
 * set one up that only lives in focus mode (the "focus" zone).
 */
function SpotifyPanel() {
  const { widgets, insert } = useData();
  const [editing, setEditing] = useState(false);
  const all = widgets.filter((w) => w.type === "spotify");
  const ready = (w: Widget) => {
    const c = w.config as WidgetConfigs["spotify"];
    return !!c.url || c.source === "account";
  };
  const widget = all.find((w) => w.zone === "focus" && ready(w)) ?? all.find(ready) ?? all[0];
  const edit = () => {
    if (!widget) insert("widgets", { type: "spotify", zone: "focus", config: {}, sort: 1 } as Partial<Widget>);
    setEditing(true);
  };
  return (
    <div className="group/spotify relative">
      {widget ? (
        <SpotifyWidget widget={widget} onEdit={edit} />
      ) : (
        <button onClick={edit} className="card w-full p-5 text-center text-sm text-muted hover:text-text">
          {t("🎵 Paste a Spotify link (playlist, album, song or podcast)")}
        </button>
      )}
      {widget && (
        <button
          className="mt-1.5 flex items-center gap-1 rounded-md px-2 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
          onClick={edit}
        >
          <Pencil size={11} /> {t("Change playlist or style")}
        </button>
      )}
      {/* On the page itself, so it opens over the Spotify player (which sits above focus mode). */}
      {editing &&
        widget &&
        createPortal(
          <Modal title={t("Spotify")} onClose={() => setEditing(false)}>
            <SpotifyEditor widget={widget} />
            <div className="mt-4 flex justify-end">
              <button className="btn btn-primary" onClick={() => setEditing(false)}>
                {t("Done")}
              </button>
            </div>
          </Modal>,
          document.body,
        )}
    </div>
  );
}

const statusLabel = (s: ChapterStatus) => CHAPTER_STATUSES.find((x) => x.id === s)?.label ?? s;

/** Your courses this semester and how far you are. Open one to see its chapters and start on one. */
function CoursesPanel() {
  const { activeTerm, coursesForTerm } = useData();
  const [open, setOpen] = useState<string | null>(null);
  const courses = coursesForTerm(activeTerm);
  return (
    <div className="card divide-y divide-line">
      {courses.length === 0 && <p className="p-4 text-sm text-muted">{t("No courses in this semester yet.")}</p>}
      {courses.map((c) => (
        <CourseRow key={c.id} course={c} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />
      ))}
    </div>
  );
}

function CourseRow({ course, open, onToggle }: { course: Course; open: boolean; onToggle: () => void }) {
  const { chapters } = useData();
  const { flow } = useTimer();
  const list = chapters.filter((x) => x.course_id === course.id).sort((a, b) => a.sort - b.sort);
  const count = (s: ChapterStatus) => list.filter((x) => x.status === s).length;
  const mastered = count("mastered");
  const ready = count("ready");
  const pct = (n: number) => `${list.length ? (n / list.length) * 100 : 0}%`;
  return (
    <div>
      <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left" onClick={onToggle} aria-expanded={open}>
        <Icon value={course.icon} size={16} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-medium" title={course.name}>
              {course.name}
            </span>
            <span className="shrink-0 text-xs text-muted tabular-nums">
              {list.length
                ? t("{n} of {total} ready", { n: ready + mastered, total: list.length })
                : t("No chapters yet")}
            </span>
          </span>
          <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-hover">
            <span className="transition-[width]" style={{ width: pct(mastered), background: "var(--st-mastered)" }} />
            <span className="transition-[width]" style={{ width: pct(ready), background: "var(--st-ready)" }} />
          </span>
        </span>
        <ChevronRight size={14} className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && list.length > 0 && (
        <ul className="px-2 pb-2">
          {list.map((ch) => {
            const now = flow.task?.itemId === ch.id;
            return (
              <li key={ch.id}>
                <button
                  className={`group/ch flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${now ? "bg-hover" : ""}`}
                  disabled={now}
                  onClick={() =>
                    flow.setTask({
                      kind: "chapter",
                      itemId: ch.id,
                      courseId: course.id,
                      chapterId: ch.id,
                      label: `${course.name} · ${ch.title}`,
                    })
                  }
                  title={now ? undefined : t("Work on this")}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: ch.status === "todo" ? "var(--muted)" : `var(--st-${ch.status})` }}
                  />
                  <span className="min-w-0 flex-1 truncate">{ch.title}</span>
                  <span className={`shrink-0 text-xs text-muted ${now ? "" : "group-hover/ch:hidden"}`}>
                    {now ? t("Now") : statusLabel(ch.status)}
                  </span>
                  {!now && (
                    <span className="hidden shrink-0 items-center gap-1 text-xs font-medium text-accent group-hover/ch:flex">
                      <Play size={11} fill="currentColor" /> {t("Work on this")}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
