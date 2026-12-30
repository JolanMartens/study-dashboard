"use client";

import { VideoHost } from "./widgets/VideoHost";
import { WaterReminder } from "./widgets/WaterWidget";
import { DialogHost } from "./Dialogs";
import { LessonSync } from "./courses/LessonSync";
import { useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, LogOut, Search, Settings, ShieldCheck } from "lucide-react";
import { NAV, SETTINGS, STATS, tabShown } from "./navItems";
import { CommandPalette, OPEN_PALETTE_EVENT } from "./CommandPalette";
import { PauseBars } from "./focus/Paused";
import { TimerProvider, formatClock, formatHM, useTimer, useTimerPaused } from "./focus/TimerProvider";
import { SessionReviewProvider } from "./focus/SessionReview";
import { RoomProvider, useRoom } from "./social/Room";
import { FocusLayer } from "./focus/FocusMode";
import { Logo, Wordmark } from "./Logo";
import { Shortcuts } from "./Shortcuts";
import { ChristmasCountdown, FestiveLights, Snow } from "./festive/Festive";
import { MobileShell } from "./mobile/MobileShell";
import { Onboarding } from "./Onboarding";
import { HistoryNews } from "./day/StudyHistory";
import { AutoBreakQr } from "./focus/BreakQr";
import { KairosReady } from "./focus/KairosTest";
import { RecapNews } from "./stats/DayRecap";
import { useData } from "@/lib/data";
import { Popover, MenuItem } from "./ui";
import { ToastHost } from "./Toast";
import { getLang, setLanguage, t } from "@/lib/i18n";
import { useT } from "@/lib/useT";
import { useIsPhone } from "@/lib/useIsPhone";
import { localTimeZone } from "@/lib/push";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, authReady, user, signOut, error, clearError, profile, setProfile } = useData();
  const path = usePathname();
  const router = useRouter();
  const isPhone = useIsPhone();
  const tl = useT(); // the loading screen is rendered on the server too

  useEffect(() => {
    if (authReady && !user) router.replace("/login");
  }, [authReady, user, router]);

  // Your language follows you to other devices: switch when your profile says another one than this device.
  const language = profile?.language;
  useEffect(() => {
    if (language && language !== getLang()) setLanguage(language);
  }, [language]);

  // Notifications come at your local time: keep the time zone up to date when you travel (or move).
  const pushTz = profile?.push_on ? profile.tz : null;
  useEffect(() => {
    if (pushTz === null) return;
    const here = localTimeZone();
    if (pushTz !== here) setProfile({ tz: here });
  }, [pushTz, setProfile]);

  if (!authReady || loading || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-muted" aria-busy="true">
        <span className="loading-bob">
          <Logo size={44} />
        </span>
        <span>{authReady && user ? tl("Getting your dashboard ready…") : tl("Loading…")}</span>
      </div>
    );
  }

  const avatar = user.photoURL ?? undefined;
  const nav = NAV.filter((n) => tabShown(profile, n.href));
  const showStats = tabShown(profile, STATS.href);
  const name = user.name ?? user.email ?? "";

  return (
    <SessionReviewProvider>
      <TimerProvider>
        <RoomProvider>
          <DialogHost />
          <LessonSync />
          <div className="min-h-screen">
            <PageBehindFocus>
              {/* Phones have a header per page and a tab bar instead (components/mobile). */}
              <header className="max-md:hidden sticky top-0 z-30 print:hidden border-b border-line bg-bg/90 backdrop-blur">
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
                    {nav.map(({ href, label, icon: Icon }) => {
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
                          {/* Names show from laptop width; with only a few tabs a bit sooner. */}
                          <span className={nav.length <= 3 ? "hidden md:inline" : "hidden lg:inline"}>{label}</span>
                        </Link>
                      );
                    })}
                  </nav>
                  <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
                    <ChristmasCountdown />
                    <RoomPill />
                    <TimerPill />
                    <button
                      data-tour="search"
                      onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
                      className={`flex ${iconLink(false)}`}
                      title={t("Search or run (Ctrl K)")}
                      aria-label={t("Search or run (Ctrl K)")}
                    >
                      <Search size={15} />
                    </button>
                    {showStats && (
                      <Link
                        href="/stats"
                        title={t("Stats")}
                        aria-label={t("Stats")}
                        aria-current={path.startsWith("/stats") ? "page" : undefined}
                        className={`hidden md:flex ${iconLink(path.startsWith("/stats"))}`}
                      >
                        <BarChart3 size={15} />
                      </Link>
                    )}
                    <Link
                      href="/settings"
                      data-tour="nav-/settings"
                      title={t("Settings")}
                      aria-label={t("Settings")}
                      aria-current={path.startsWith("/settings") ? "page" : undefined}
                      className={`hidden md:flex ${iconLink(path.startsWith("/settings"))}`}
                    >
                      <Settings size={15} />
                    </Link>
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
                            <ShieldCheck size={14} /> {t("Privacy policy")}
                          </MenuItem>
                          <MenuItem onClick={signOut}>
                            <LogOut size={14} /> {t("Sign out")}
                          </MenuItem>
                        </>
                      )}
                    </Popover>
                  </div>
                </div>
              </header>
              {profile && !profile.privacy_accepted_at && (
                <div className="mx-auto mt-3 flex max-w-[1600px] max-md:mx-3 max-md:rounded-2xl flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-4 py-2 text-sm print:hidden">
                  <ShieldCheck size={16} className="text-accent" />
                  <span className="flex-1">
                    {t("studydough now has a")}{" "}
                    <Link href="/privacypolicy" className="text-accent underline">
                      {t("privacy policy")}
                    </Link>{" "}
                    {t("explaining what is stored and your rights. Please read it.")}
                  </span>
                  <button
                    className="btn btn-primary py-1"
                    onClick={() => setProfile({ privacy_accepted_at: new Date().toISOString() })}
                  >
                    {t("OK, I agree")}
                  </button>
                </div>
              )}
              {error && (
                <div className="mx-auto mt-3 flex max-w-[1600px] max-md:mx-3 max-md:rounded-2xl items-center justify-between rounded-md bg-[var(--st-todo-bg)] px-4 py-2 text-sm text-[var(--st-todo-fg)]">
                  <span>{error}</span>
                  <button className="underline" onClick={clearError}>
                    {t("Dismiss")}
                  </button>
                </div>
              )}
              <main className="mx-auto max-w-[1600px] px-4 pb-[calc(6.5rem+var(--nowbar,0px)+env(safe-area-inset-bottom))] md:px-6 md:pt-6 md:pb-6">
                {children}
              </main>
            </PageBehindFocus>
            {isPhone && <MobileShell />}
            <Snow />
            <Shortcuts />
            <CommandPalette />
            <TabTitle />
            <ToastHost />
            <WaterReminder />
            <VideoHost />
            <FocusLayer />
            <Onboarding />
            <HistoryNews />
            <RecapNews />
            <KairosReady />
            <AutoBreakQr />
          </div>
        </RoomProvider>
      </TimerProvider>
    </SessionReviewProvider>
  );
}

/**
 * The page itself. Focus mode covers the whole screen, so the page is taken out of the layout while it's open: otherwise
 * it keeps its own scrollbar next to focus mode's, and scrolls along behind it. Afterwards you're back where you were.
 */
function PageBehindFocus({ children }: { children: React.ReactNode }) {
  const { focusMode } = useTimer();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!focusMode || !el) return;
    // Read before hiding: without the page there's nothing to scroll, and the position is lost.
    const top = window.scrollY;
    const path = window.location.pathname;
    el.hidden = true;
    return () => {
      el.hidden = false;
      if (window.location.pathname === path) window.scrollTo({ top, behavior: "instant" });
    };
  }, [focusMode]);
  return <div ref={ref}>{children}</div>;
}

/** Page names for the browser tab, so a row of studydough tabs can be told apart. */
const PAGE_TITLES: [string, string][] = [
  ...[...NAV].reverse().map((n) => [n.href, n.label] as [string, string]),
  [STATS.href, STATS.label],
  [SETTINGS.href, SETTINGS.label],
];

/**
 * The browser tab's title: the page you're on, and while a timer runs or is paused its time first
 * ("18:42 Focus · My Day"), so you can see it from another tab.
 */
function TabTitle() {
  const path = usePathname();
  const { mode, running, left, state, stopwatch } = useTimer();
  const paused = useTimerPaused();
  const page = PAGE_TITLES.find(([href]) => (href === "/" ? path === "/" : path.startsWith(href)))?.[1];
  const sw = mode === "stopwatch";
  const ticking = sw ? stopwatch.running : running;
  const timer = ticking
    ? sw
      ? `⏱ ${formatHM(stopwatch.elapsed)}`
      : `${state.phase === "focus" ? "●" : "☕"} ${formatClock(left)}`
    : paused
      ? `⏸ ${sw ? formatHM(stopwatch.elapsed) : formatClock(left)}`
      : "";
  const title = [timer, page ? `${page} · studydough` : "studydough"].filter(Boolean).join(" ");
  useEffect(() => {
    document.title = title;
    // Next.js writes the page's own title when it finishes loading or navigating: put ours back.
    const head = document.querySelector("head");
    if (!head) return;
    const obs = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    obs.observe(head, { subtree: true, childList: true, characterData: true });
    return () => obs.disconnect();
  }, [title]);
  return null;
}

/** The small square icon buttons on the right of the top bar (search, stats, settings). */
const iconLink = (active: boolean) =>
  `h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border ${
    active ? "border-accent bg-hover text-text" : "border-line text-muted hover:bg-hover hover:text-text"
  }`;

/**
 * The timer in the top bar, like the study room's: a live dot (amber pause bars while paused), the time and what
 * it's for. A paused timer stays here until you resume, save or throw it away.
 * Click to open focus mode; the square stops and saves.
 */
function TimerPill() {
  const { mode, running, left, state, stopwatch, setFocusMode, stop, room } = useTimer();
  const paused = useTimerPaused();
  // In a study room the room's pill shows the (shared) timer.
  if (room) return null;
  const sw = mode === "stopwatch";
  const ticking = sw ? stopwatch.running : running;
  if (!ticking && !state.link && !paused) return null;
  const time = sw ? formatHM(stopwatch.elapsed) : formatClock(left);
  const brk = !sw && state.phase !== "focus";
  return (
    <div
      className={`mr-1 flex max-w-[260px] items-center rounded-full border text-xs tabular-nums ${
        paused ? "pause-pill" : "border-line"
      }`}
    >
      <button
        onClick={() => setFocusMode(true)}
        className={`flex min-w-0 items-center gap-1.5 whitespace-nowrap py-1 pl-2.5 hover:bg-hover ${
          state.link ? "rounded-l-full pr-1.5" : "rounded-full pr-2.5"
        }`}
        title={state.link ? t("Timer: {label}", { label: state.link.label }) : t("Open focus mode")}
      >
        {paused ? (
          <PauseBars />
        ) : (
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${ticking ? "animate-pulse" : "opacity-50"}`}
            style={{ background: brk ? "var(--st-ready)" : "var(--st-todo)" }}
          />
        )}
        {paused && <span className="font-semibold">{t("Paused")}</span>}
        {state.link && <span className="hidden min-w-0 truncate lg:inline">{state.link.label} ·</span>}
        <span className={`shrink-0 ${paused ? "pause-blink" : ""}`}>
          {brk ? t("Break {time}", { time: time }) : time}
        </span>
      </button>
      {state.link && (
        <button
          onClick={stop}
          className="flex h-full items-center rounded-r-full border-l border-line px-1.5 py-1 text-muted hover:bg-hover hover:text-text"
          title={t("Stop and save")}
          aria-label={t("Stop and save")}
        >
          <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
            <rect width="10" height="10" rx="2" fill="currentColor" />
          </svg>
        </button>
      )}
    </div>
  );
}

/** Shows the study room's timer in the header while you're in a room. */
function RoomPill() {
  const { room, left, running, mode, elapsed } = useRoom();
  const paused = useTimerPaused();
  if (!room) return null;
  const free = mode === "free";
  const mm = free
    ? `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0")}`
    : String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String((free ? elapsed : left) % 60).padStart(2, "0");
  return (
    <Link
      href="/friends"
      title={t("Study room: {name}", { name: room.name })}
      className={`mr-1 flex max-w-[220px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs tabular-nums hover:bg-hover md:flex ${
        paused ? "pause-pill" : "border-line"
      }`}
    >
      {paused ? (
        <PauseBars />
      ) : (
        <span
          className={`h-2 w-2 rounded-full ${running ? "animate-pulse" : ""}`}
          style={{
            background: free ? "var(--accent)" : room.phase === "focus" ? "var(--st-todo)" : "var(--st-ready)",
          }}
        />
      )}
      {paused && <span className="font-semibold">{t("Paused")}</span>}
      <span className="hidden min-w-0 truncate 2xl:inline">{room.name} ·</span>
      <span className={`shrink-0 ${paused ? "pause-blink" : ""}`}>
        {mm}:{ss}
      </span>
    </Link>
  );
}
