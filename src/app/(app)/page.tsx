"use client";

import Link from "next/link";
import { useData } from "@/lib/data";
import { TasksTable, DueSoon } from "@/components/tasks/TasksTable";
import { CourseCard } from "@/components/courses/CourseCard";
import { TermSelector } from "@/components/TermSelector";
import { Sidebar } from "@/components/widgets/Sidebar";

const GRID: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 lg:grid-cols-2",
  3: "grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3",
};

export default function DashboardPage() {
  const { activeTerm, coursesForTerm, profile } = useData();
  const courses = coursesForTerm(activeTerm);

  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="page-title text-3xl font-bold">Dashboard</h1>
          <div className="ml-auto">
            <TermSelector />
          </div>
        </div>
        <DueSoon />
        <TasksTable />

        <section className="mt-10">
          {courses.length === 0 ? (
            <div className="card p-8 text-center text-muted">
              No courses in {activeTerm?.name ?? "this semester"} yet.{" "}
              <Link href="/courses" className="text-accent underline">
                Add your courses
              </Link>
            </div>
          ) : (
            <div className={`grid gap-5 ${GRID[profile?.course_columns ?? 2]}`}>
              {courses.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          )}
        </section>
      </div>
      <aside className="w-full shrink-0 xl:w-[360px]">
        <Sidebar />
      </aside>
    </div>
  );
}
