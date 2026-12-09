"use client";

import { DialogHost } from "./Dialogs";
import { LessonSync } from "./courses/LessonSync";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  LayoutDashboard,
  Sun,
  LogOut,
  Search,
  ShieldCheck,
  Settings,
  Users,
} from "lucide-react";
import { CommandPalette, OPEN_PALETTE_EVENT } from "./CommandPalette";
import { TimerProvider } from "./focus/TimerProvider";
import { SessionReviewProvider } from "./focus/SessionReview";
import { RoomProvider, useRoom } from "./social/Room";
import { FocusLayer } from "./focus/FocusMode";
import { Logo, Wordmark } from "./Logo";
import { Shortcuts } from "./Shortcuts";
import { ChristmasCountdown, FestiveLights, Snow } from "./festive/Festive";
import { MobileNav } from "./MobileNav";
import { Onboarding } from "./Onboarding";
import { useData } from "@/lib/data";
import { Popover, MenuItem } from "./ui";

/** Stats sits as an icon in the top right (and under More on phones). */
const STATS = { href: "/stats", label: "Stats", icon: BarChart3 };
const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/day", label: "My Day", icon: Sun },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/exams", label: "Exams", icon: CalendarCheck },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, authReady, user, signOut, error, clearError, profile, setProfile } = useData();
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (authReady && !user) router.replace("/login");
  }, [authReady, user, router]);

  if (!authReady || loading || !user) {
    return <div className="flex min-h-screen items-center justify-center text-muted">Loading…</div>;
  }

  const avatar = user.photoURL ?? undefined;
  const name = user.name ?? user.email ?? "";

  return (
    <SessionReviewProvider>
      <TimerProvider>
        <RoomProvider>
          <DialogHost />
          <LessonSync />
          <div className="min-h-screen">
            <header className="sticky top-0 z-30 print:hidden border-b border-line bg-bg/90 backdrop-blur">
              <FestiveLights />
              <div className="mx-auto flex h-12 max-w-[1600px] items-center gap-1 px-4 sm:px-6">
                <Link href="/" className="mr-2 flex shrink-0 items-center gap-2 font-semibold xl:mr-4">
                  <span className="hidden sm:inline-flex">
                    <Wordmark height={24} />
                  </span>
                  <span className="sm:hidden">
                    <Logo size={26} />
                  </span>
                </Link>
                {/* Labels only show when there's room for all of them; otherwise icons with a tooltip. */}
                <nav className="hidden min-w-0 gap-0.5 md:flex xl:gap-1">
                  {NAV.map(({ href, label, icon: Icon }) => {
                    const active = href === "/" ? path === "/" : path.startsWith(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        data-tour={`nav-${href}`}
                        aria-current={active ? "page" : undefined}
                        title={label}
                        aria-label={label}
                        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-sm xl:px-2.5 ${
                          active ? "bg-hover font-medium" : "text-muted hover:bg-hover hover:text-text"
                        }`}
                      >
                        <Icon size={15} />
                        <span className="hidden xl:inline">{label}</span>
                      </Link>
                    );
                  })}
                </nav>
                <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
                  <ChristmasCountdown />
                  <RoomPill />
                  <Link
                    href="/stats"
                    title="Stats"
                    aria-label="Stats"
                    aria-current={path.startsWith("/stats") ? "page" : undefined}
                    className={`hidden h-[30px] items-center justify-center rounded-md border px-2 md:flex ${
                      path.startsWith("/stats")
                        ? "border-accent bg-hover text-text"
                        : "border-line text-muted hover:bg-hover hover:text-text"
                    }`}
                  >
                    <BarChart3 size={15} />
                  </Link>
                  <button
                    data-tour="search"
                    onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
                    className="flex items-center gap-2 whitespace-nowrap rounded-md border border-line px-2.5 py-1 text-sm text-muted hover:bg-hover hover:text-text"
                    title="Command palette (Ctrl K)"
                  >
                    <Search size={14} />
                    <span className="hidden 2xl:inline">Search or run…</span>
                    <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] 2xl:inline">
                      Ctrl K
                    </kbd>
                  </button>
                  <Popover
                    align="right"
                    trigger={({ toggle }) => (
                      <button onClick={toggle} className="flex items-center rounded-full" title={name}>
                        {avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={avatar} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-hover text-xs font-semibold">
                            {name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </button>
                    )}
                  >
                    {() => (
                      <>
                        <div className="truncate px-2 py-1.5 text-xs text-muted">{user?.email}</div>
                        <MenuItem onClick={() => router.push("/privacypolicy")}>
                          <ShieldCheck size={14} /> Privacy policy
                        </MenuItem>
                        <MenuItem onClick={signOut}>
                          <LogOut size={14} /> Sign out
                        </MenuItem>
                      </>
                    )}
                  </Popover>
                </div>
              </div>
            </header>
            {profile && !profile.privacy_accepted_at && (
              <div className="mx-auto mt-3 flex max-w-[1600px] flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-4 py-2 text-sm print:hidden">
                <ShieldCheck size={16} className="text-accent" />
                <span className="flex-1">
                  studydough now has a{" "}
                  <Link href="/privacypolicy" className="text-accent underline">
                    privacy policy
                  </Link>{" "}
                  explaining what is stored and your rights. Please read it.
                </span>
                <button
                  className="btn btn-primary py-1"
                  onClick={() => setProfile({ privacy_accepted_at: new Date().toISOString() })}
                >
                  OK, I agree
                </button>
              </div>
            )}
            {error && (
              <div className="mx-auto mt-3 flex max-w-[1600px] items-center justify-between rounded-md bg-[var(--st-todo-bg)] px-4 py-2 text-sm text-[var(--st-todo-fg)]">
                <span>{error}</span>
                <button className="underline" onClick={clearError}>
                  Dismiss
                </button>
              </div>
            )}
            <main className="mx-auto max-w-[1600px] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 md:pb-6">
              {children}
            </main>
            <MobileNav items={[...NAV, STATS]} />
            <Snow />
            <Shortcuts />
            <CommandPalette />
            <FocusLayer />
            <Onboarding />
          </div>
        </RoomProvider>
      </TimerProvider>
    </SessionReviewProvider>
  );
}

/** Shows the study room's timer in the header while you're in a room. */
function RoomPill() {
  const { room, left, running, mode, elapsed } = useRoom();
  if (!room) return null;
  const free = mode === "free";
  const mm = free
    ? `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0")}`
    : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String((free ? elapsed : left) % 60).padStart(2, "0");
  return (
    <Link
      href="/friends"
      title={`Study room: ${room.name}`}
      className="mr-1 flex max-w-[220px] items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-2.5 py-1 text-xs tabular-nums hover:bg-hover md:flex"
    >
      <span
        className={`h-2 w-2 rounded-full ${running ? "animate-pulse" : ""}`}
        style={{ background: free ? "var(--accent)" : room.phase === "focus" ? "var(--st-todo)" : "var(--st-ready)" }}
      />
      <span className="hidden min-w-0 truncate 2xl:inline">{room.name} ·</span>
      <span className="shrink-0">
        {mm}:{ss}
      </span>
    </Link>
  );
}
