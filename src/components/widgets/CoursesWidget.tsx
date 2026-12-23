"use client";

import { useState } from "react";
import { ChevronRight, Play } from "lucide-react";
import { useData } from "@/lib/data";
import { CHAPTER_STATUSES } from "@/lib/constants";
import type { ChapterStatus, Course, Widget, WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";
import { Icon } from "../Icon";
import { useTimer } from "../focus/TimerProvider";

const statusLabel = (s: ChapterStatus) => CHAPTER_STATUSES.find((x) => x.id === s)?.label ?? s;

/** Your courses this semester and how far you are. Open one to see its chapters and start on one. */
export function CoursesWidget({ widget }: { widget: Widget }) {
  const { activeTerm, coursesForTerm } = useData();
  const cfg = widget.config as WidgetConfigs["courses"];
  const [open, setOpen] = useState<string | null>(null);
  const courses = coursesForTerm(activeTerm);
  return (
    <div className="card pb-1">
      <h3 className="px-4 pt-3 pb-1 text-sm font-semibold">{cfg.title || t("Courses")}</h3>
      {courses.length === 0 && <p className="px-4 pb-3 text-sm text-muted">{t("No courses in this semester yet.")}</p>}
      <div className="divide-y divide-line">
        {courses.map((c) => (
          <CourseRow key={c.id} course={c} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />
        ))}
      </div>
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
