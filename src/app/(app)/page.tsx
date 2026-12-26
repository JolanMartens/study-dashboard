"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { useData } from "@/lib/data";
import { tracksLessons } from "@/lib/lessons";
import { COURSE_LAYOUTS, LAYOUT_CLASS, courseLayoutOf } from "@/components/courses/layouts";
import { TasksTable, DueSoon } from "@/components/tasks/TasksTable";
import { CourseCard } from "@/components/courses/CourseCard";
import { SortableList } from "@/components/Sortable";
import { TermSelector } from "@/components/TermSelector";
import { WidgetBoard, WidgetZone } from "@/components/widgets/Sidebar";
import { MobileHome } from "@/components/mobile/Home";
import { useIsPhone } from "@/lib/useIsPhone";
import { t } from "@/lib/i18n";

export default function DashboardPage() {
  return useIsPhone() ? <MobileHome /> : <Dashboard />;
}

function Dashboard() {
  const { activeTerm, coursesForTerm, profile, setProfile, update, reorder } = useData();
  const courses = coursesForTerm(activeTerm);
  const layout = courseLayoutOf(profile);
  const allCollapsed = courses.length > 0 && courses.every((c) => c.collapsed);
  const anyLessons = courses.some((c) => tracksLessons(c, profile));
  const courseTab = profile?.course_tab === "lessons" ? "lessons" : "chapters";

  return (
    <WidgetBoard>
      {profile?.top_bar && (
        <div className="mb-8">
          <WidgetZone zone="top" />
        </div>
      )}
      <div className="flex flex-col gap-8 xl:flex-row">
        {profile?.left_bar && (
          <ResizableAside side="left">
            <WidgetZone zone="left" />
          </ResizableAside>
        )}
        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="page-title text-3xl font-bold">{t("Dashboard")}</h1>
            <div className="ml-auto">
              <TermSelector />
            </div>
          </div>
          <DueSoon />
          <TasksTable />

          <section className="mt-10">
            {courses.length === 0 ? (
              <div className="card p-8 text-center text-muted">
                {t("No courses in {v} yet.", { v: activeTerm?.name ?? t("this semester") })}
                <Link href="/courses" className="text-accent underline">
                  {t("Add your courses")}
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-end gap-1">
                  <button
                    className="icon-btn"
                    title={allCollapsed ? t("Expand all courses") : t("Collapse all courses")}
                    onClick={() => courses.forEach((c) => update("courses", c.id, { collapsed: !allCollapsed }))}
                  >
                    {allCollapsed ? <ChevronsUpDown size={15} /> : <ChevronsDownUp size={15} />}
                  </button>
                  <span className="mx-1 h-4 w-px bg-line" />
                  {anyLessons && (
                    <>
                      <div
                        className="flex rounded-md bg-hover p-0.5 text-xs font-medium"
                        role="group"
                        aria-label={t("Open courses on")}
                        title={t("What every course card opens on. Saved to your account.")}
                      >
                        {(["chapters", "lessons"] as const).map((tab) => (
                          <button
                            key={tab}
                            aria-pressed={courseTab === tab}
                            onClick={() => setProfile({ course_tab: tab })}
                            className={`rounded px-2 py-1 capitalize ${
                              courseTab === tab ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"
                            }`}
                          >
                            {t(tab)}
                          </button>
                        ))}
                      </div>
                      <span className="mx-1 h-4 w-px bg-line" />
                    </>
                  )}
                  {COURSE_LAYOUTS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      title={label}
                      aria-pressed={layout === id}
                      onClick={() => setProfile({ course_layout: id })}
                      className={`icon-btn ${layout === id ? "bg-hover text-text" : ""}`}
                    >
                      <Icon size={15} />
                    </button>
                  ))}
                </div>
                {layout === "masonry" ? (
                  // Masonry balances the columns itself, so manual order is off here.
                  <div className={LAYOUT_CLASS[layout]}>
                    {courses.map((c) => (
                      <CourseCard key={c.id} course={c} />
                    ))}
                  </div>
                ) : (
                  <SortableList
                    grid={layout !== "list"}
                    className={`${LAYOUT_CLASS[layout]} [&>*>*]:h-full`}
                    items={courses}
                    onReorder={(ids) => reorder("courses", ids)}
                    renderItem={(c, handle) => <CourseCard course={c} handle={handle} />}
                  />
                )}
              </>
            )}
          </section>
        </div>
        <ResizableAside side="right">
          <WidgetZone zone="right" />
        </ResizableAside>
      </div>
      {profile?.bottom_bar && (
        <div className="mt-10">
          <WidgetZone zone="bottom" />
        </div>
      )}
    </WidgetBoard>
  );
}

/** A sidebar you can make wider or narrower by dragging its inner edge (on wide screens). */
function ResizableAside({ side, children }: { side: "left" | "right"; children: React.ReactNode }) {
  const { profile, setProfile } = useData();
  const key = side === "left" ? "left_width" : "right_width";
  const saved = profile?.[key] ?? (side === "left" ? 300 : 360);
  const [dragW, setDragW] = useState<number | null>(null);
  const width = dragW ?? saved;

  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    let last = saved;
    const move = (ev: PointerEvent) => {
      const dx = side === "right" ? x0 - ev.clientX : ev.clientX - x0;
      last = Math.round(Math.max(240, Math.min(640, saved + dx)));
      setDragW(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
      setProfile({ [key]: last });
      setDragW(null);
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <aside
      className="relative w-full shrink-0 xl:w-[var(--sw)]"
      style={{ "--sw": `${width}px` } as React.CSSProperties}
    >
      <div
        onPointerDown={start}
        onDoubleClick={() => setProfile({ [key]: side === "left" ? 300 : 360 })}
        title={t("Drag to resize · double-click to reset")}
        className={`group/edge absolute inset-y-0 hidden w-4 cursor-col-resize touch-none xl:block ${
          side === "right" ? "-left-6" : "-right-6"
        }`}
      >
        <div
          className={`mx-auto h-full w-0.5 rounded-full transition-colors ${
            dragW !== null ? "bg-accent" : "group-hover/edge:bg-line"
          }`}
        />
      </div>
      {children}
    </aside>
  );
}
