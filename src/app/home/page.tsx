/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { StackedLogo, Wordmark } from "@/components/Logo";
import { CONTACT, DONATE_URL, FEEDBACK_URL, OWNER, SITE_DESCRIPTION } from "@/lib/site";
import { FeatureTabs, type Feature } from "./FeatureTabs";

// The public front page. Signed-out visitors of "/" land here; signed-in people go straight to their dashboard.
export const metadata: Metadata = {
  title: { absolute: "studydough: free study planner and exam planner for students" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/home" },
};

const FEATURES: Feature[] = [
  {
    id: "dashboard",
    tab: "Dashboard",
    title: "Everything for this semester on one page",
    points: [
      "Your courses with their chapters: click a chapter to move it from To-do to Active, Ready and Mastered.",
      "Tasks with a context, priority and due date, and a Due soon strip so nothing sneaks up on you.",
      "Widgets you arrange yourself: countdown to the end of the semester, focus timer, progress chart, habits, notes, weather, Spotify…",
      "Ten themes, from calm Notion-like light and dark to Arcade, Neon and Bordeaux.",
    ],
    img: "/landing/dashboard.webp",
    alt: "The studydough dashboard with tasks, courses, chapters and widgets",
  },
  {
    id: "exams",
    tab: "Exam planner",
    title: "A study plan for the exam period in minutes",
    points: [
      "Add your exams and see the days before them as a calendar, split in morning, afternoon and evening.",
      "Auto-fill asks a few quick questions and spreads the chapters you still need over the free spots.",
      "Days off, like every Sunday, stay free. The day before each exam is for going over everything once more.",
      "Print it as a PDF or share your exam days with friends.",
    ],
    img: "/landing/exams.webp",
    alt: "The exam planner with a calendar of study blocks before each exam",
  },
  {
    id: "day",
    tab: "My Day",
    title: "Know what to do today",
    points: [
      "Today's planned chapters, lessons and tasks in one list, with your classes from your timetable next to it.",
      "Press play on a block to start the focus timer for that exact chapter.",
      "Paste your TimeEdit, Google or Outlook calendar link and your classes show up by themselves.",
    ],
    img: "/landing/day.webp",
    alt: "My Day with today's plan, classes and the next exams",
  },
  {
    id: "focus",
    tab: "Focus timer",
    title: "Focus mode with calm sounds",
    points: [
      "Pomodoro or a free stopwatch. Every minute is saved to the right course and chapter.",
      "Full-screen focus mode with rain, waves, a fireplace or brown noise, made in your browser.",
      "A small always-on-top timer window while you work in other tabs.",
    ],
    img: "/landing/focus.webp",
    alt: "Full-screen focus mode with a 25 minute timer and sounds",
  },
  {
    id: "friends",
    tab: "Study with friends",
    title: "Study together, even when you're apart",
    points: [
      "Study rooms: everyone runs the same timer and sees who's there.",
      "See which friends are studying right now and a friendly weekly ranking.",
      "Share a course with your class so everyone gets the same chapters with their own progress.",
      "Only friends who have your code see anything, and your tasks and notes are never shared.",
    ],
    img: "/landing/friends.webp",
    alt: "The Friends page with a study room and a weekly ranking",
  },
  {
    id: "stats",
    tab: "Stats",
    title: "See how your studying adds up",
    points: [
      "A week recap you can save as an image: study time, chapters ready, top courses.",
      "Your best hours and days, a year heatmap, and time per chapter.",
      "Streaks and a daily goal ring to keep you going.",
    ],
    img: "/landing/stats.webp",
    alt: "Stats with a week recap, study time and the hours you study most",
  },
];

const FAQ = [
  ["Is it free?", "Yes. Every feature you see here is free. There are no ads."],
  [
    "Who can see my data?",
    "Only you. Each account can only read its own data. Friends only see what you choose to share on the Friends tab, and only if they have your code.",
  ],
  [
    "Where is my data stored?",
    "In Google Firebase, in a data center in the European Union. You can download all your data or delete your account at any time in Settings.",
  ],
  ["Does it work on my phone?", "Yes. Open the site on your phone and choose Add to Home Screen, and it opens like an app."],
  ["Is it in Dutch?", "Yes. The app is in English and Dutch: pick your language in Settings › Appearance."],
  ["Do I need Notion?", "No. studydough started as a Notion dashboard, but it's a website of its own. You only need an email address or a Google account."],
];

const SMALL = [
  ["🎨", "Ten themes and three fonts"],
  ["🇧🇪", "English and Dutch"],
  ["📅", "Timetable from your calendar link"],
  ["⌨️", "Keyboard shortcuts and Ctrl+K"],
  ["📱", "Works on your phone"],
  ["🔁", "Recurring tasks"],
  ["📖", "Reading and habit trackers"],
  ["🎉", "Confetti when a chapter is mastered"],
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-bg text-[var(--text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
          <Link href="/home" aria-label="studydough">
            <Wordmark height={26} />
          </Link>
          <div className="ml-auto hidden gap-5 text-sm text-muted sm:flex">
            <a href="#features" className="hover:text-[var(--text)]">Features</a>
            <a href="#faq" className="hover:text-[var(--text)]">FAQ</a>
            <a href="#about" className="hover:text-[var(--text)]">About</a>
          </div>
          <Link href="/login" className="ml-auto rounded-lg bg-[#2b2420] px-4 py-1.5 text-sm font-semibold text-white hover:bg-black sm:ml-2">
            Sign in
          </Link>
        </nav>
      </header>

      <main>
        <section className="bg-[#f5ead8] text-[#2b2420]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-[1fr_1.35fr] md:py-20">
            <div>
              <h1 className="mb-4 text-4xl font-bold leading-tight md:text-5xl">
                Plan your courses, exams and study time in one place.
              </h1>
              <p className="mb-7 text-lg text-[#6b5d52]">
                studydough is a free study planner made by a student, for students. Track every chapter, let the exam
                planner fill your study days, and focus with friends in study rooms.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/login" className="rounded-lg bg-[#2b2420] px-5 py-2.5 font-semibold text-white hover:bg-black">
                  Start for free
                </Link>
                <a href="#features" className="rounded-lg border border-[#2b2420]/25 px-5 py-2.5 font-semibold hover:bg-white/40">
                  See what it does
                </a>
              </div>
              <p className="mt-4 text-sm text-[#6b5d52]">Free · No ads · Your data stays in the EU</p>
            </div>
            <img
              src="/landing/dashboard.webp"
              alt="The studydough dashboard"
              width={1440}
              height={900}
              fetchPriority="high"
              className="w-full rounded-xl border border-black/10 shadow-[0_20px_60px_-15px_rgba(60,40,20,0.45)]"
            />
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
          <h2 className="mb-2 text-center text-3xl font-bold">What you can do</h2>
          <p className="mx-auto mb-8 max-w-xl text-center text-muted">
            Built around how studying actually goes: chapters, exam periods and the days in between.
          </p>
          <FeatureTabs features={FEATURES} />
          <ul className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            {SMALL.map(([icon, text]) => (
              <li key={text} className="card flex items-center gap-2 px-3 py-2.5 text-sm">
                <span aria-hidden>{icon}</span>
                {text}
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y border-[var(--line)] bg-[var(--hover)]/50">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-12 sm:grid-cols-3">
            {[
              ["Free", "Every feature, no trial, no ads. Optional cosmetics may come later; studying stays free."],
              ["Private", "Your account only sees itself. Nothing is sold, and there are no tracking cookies."],
              ["Made in Belgium", "Built by a student who uses it every day, with data stored in the European Union."],
            ].map(([title, text]) => (
              <div key={title}>
                <h3 className="mb-1 font-semibold">{title}</h3>
                <p className="text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-16">
          <h2 className="mb-6 text-center text-3xl font-bold">Questions</h2>
          <div className="space-y-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="card group px-4 py-3">
                <summary className="cursor-pointer list-none font-medium">
                  <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
                  {q}
                </summary>
                <p className="mt-2 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="about" className="scroll-mt-20 bg-[#f5ead8] text-[#2b2420]">
          <div className="mx-auto max-w-3xl px-5 py-14 text-center">
            <h2 className="mb-3 text-3xl font-bold">Hi{OWNER ? `, I'm ${OWNER.split(" ")[0]}` : ""} 👋</h2>
            <p className="mb-3 text-[#4f4339]">
              I&apos;m a student and I build studydough on my own, next to my studies. It started as my personal Notion
              study dashboard, and grew into this website so my friends could use it too.
            </p>
            <p className="mb-6 text-[#4f4339]">
              Missing something, or found a bug? I read every message. And if studydough helps you, a coffee keeps the
              servers (and me) running.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {FEEDBACK_URL && (
                <a href={FEEDBACK_URL} target="_blank" rel="noopener" className="rounded-lg border border-[#2b2420]/25 px-5 py-2.5 font-semibold hover:bg-white/40">
                  Send feedback
                </a>
              )}
              {DONATE_URL && (
                <a href={DONATE_URL} target="_blank" rel="noopener" className="rounded-lg bg-[#2b2420] px-5 py-2.5 font-semibold text-white hover:bg-black">
                  ☕ Buy me a coffee
                </a>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 text-center">
          <StackedLogo width={170} />
          <h2 className="mb-5 mt-4 text-2xl font-bold">Ready for your next exam period?</h2>
          <Link href="/login" className="inline-block rounded-lg bg-[#2b2420] px-6 py-2.5 font-semibold text-white hover:bg-black">
            Start for free
          </Link>
        </section>
      </main>

      <footer className="border-t border-[var(--line)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-6 text-sm text-muted">
          <span>© studydough</span>
          <Link href="/privacypolicy" className="hover:text-[var(--text)]">Privacy</Link>
          <Link href="/terms" className="hover:text-[var(--text)]">Terms</Link>
          <Link href="/changelog" className="hover:text-[var(--text)]">What&apos;s new</Link>
          {CONTACT && (
            <a href={`mailto:${CONTACT}`} className="hover:text-[var(--text)]">
              Contact
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
