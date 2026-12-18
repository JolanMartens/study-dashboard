import type { Metadata } from "next";
import Link from "next/link";
import { StackedLogo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "What's new",
  description: "Recent updates to studydough, the free study planner.",
};

// Newest first. Add a line here when you ship something people would notice.
const ENTRIES: { date: string; items: string[] }[] = [
  {
    date: "December 2026, week 4",
    items: [
      "A front page that explains what studydough is, with link previews when you share it.",
      "Terms of use, and an updated privacy policy.",
      "Invite links: send a link to add a friend, join a study room or import a course.",
      "The week recap image and the exam plan PDF show where they were made.",
      "Behind the scenes: stronger protection against abuse, and faster, lighter syncing.",
      "Dutch translation (Settings › Appearance › Language).",
      "My Day: blocks you didn't finish on an earlier day show under Overdue.",
    ],
  },
  {
    date: "December 2026, week 3",
    items: [
      "Smart auto-fill: answer a few quick taps and get an exam plan; reroll for another one.",
      "Study rooms: focus mode, a free timer, tasks you finish together, and time that survives closing the browser.",
      "Exam planner: Compact, Standard and Full views, time estimates per chapter, your own tasks for a course.",
      "Lofi radio and YouTube embeds that keep playing when you switch pages.",
      "Undo for deletes, settings search, and fewer reads and writes for faster loading.",
    ],
  },
  {
    date: "December 2026, week 2",
    items: [
      "My Day: a daily checklist with a progress animal (bunny, dachshund or piggy) and a week planner.",
      "Lessons next to chapters, shared courses with their lessons, and layout presets.",
      "Christmas themes with snow and lights.",
      "Works properly on phones: bottom tab bar, one-day timetable, planner as a day list.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto max-w-2xl px-5 py-10 leading-relaxed">
        <Link href="/home" className="mb-8 inline-flex" aria-label="studydough home">
          <StackedLogo width={150} />
        </Link>
        <h1 className="page-title mb-6 text-3xl font-bold">What&apos;s new</h1>
        {ENTRIES.map((e) => (
          <section key={e.date} className="mb-8">
            <h2 className="mb-2 text-lg font-semibold">{e.date}</h2>
            <ul className="list-disc space-y-1 pl-5 text-[15px]">
              {e.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-10 text-sm">
          <Link href="/" className="text-accent underline">
            ← Back to the app
          </Link>
        </p>
      </div>
    </div>
  );
}
