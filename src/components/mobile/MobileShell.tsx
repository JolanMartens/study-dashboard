"use client";

/**
 * What's always there on phones: the tab bar with the + in the middle, the bar of a running timer above it, and the
 * sheets they open.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  House,
  LogOut,
  Moon,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useData } from "@/lib/data";
import { THEMES } from "@/lib/themes";
import { streak, studyTasks, weekMinutes, formatMinutes } from "@/lib/stats";
import { OPEN_PALETTE_EVENT } from "../CommandPalette";
import { PauseBars } from "../focus/Paused";
import { formatClock, formatHM, useTimer, useTimerPaused } from "../focus/TimerProvider";
import { tabShown } from "../navItems";
import { Modal } from "../ui";
import { MenuRow, RowCard, QUICK_ADD_EVENT, UserAvatar, YOU_EVENT } from "./kit";
import { QuickAdd } from "./QuickAdd";
import { planPages } from "./planPages";
import { t } from "@/lib/i18n";

type Tab = { href: string; label: string; icon: LucideIcon; match: string[] };

export function MobileShell() {
  const path = usePathname();
  const { profile } = useData();
  const [you, setYou] = useState(false);
  const [adding, setAdding] = useState(false);
  useKeyboardInset();

  useEffect(() => {
    const onYou = () => setYou(true);
    const onAdd = () => setAdding(true);
    window.addEventListener(YOU_EVENT, onYou);
    window.addEventListener(QUICK_ADD_EVENT, onAdd);
    return () => {
      window.removeEventListener(YOU_EVENT, onYou);
      window.removeEventListener(QUICK_ADD_EVENT, onAdd);
    };
  }, []);

  // Four places: the usual ones, or the next in line when you turned a tab off in Settings.
  const plan = planPages(profile);
  const shown = (href: string) => tabShown(profile, href);
  const all: (Tab | false)[] = [
    { href: "/", label: t("Home"), icon: House, match: ["/"] },
    plan.length > 0 && {
      href: plan[0].href,
      label: t("Plan"),
      icon: CalendarDays,
      match: ["/day", "/timetable", "/exams"],
    },
    shown("/courses") && { href: "/courses", label: t("Courses"), icon: BookOpen, match: ["/courses"] },
    shown("/friends") && { href: "/friends", label: t("Friends"), icon: Users, match: ["/friends"] },
    shown("/stats") && { href: "/stats", label: t("Stats"), icon: BarChart3, match: ["/stats"] },
    { href: "/settings", label: t("Settings"), icon: Settings, match: ["/settings"] },
  ];
  const tabs = all.filter((x): x is Tab => !!x).slice(0, 4);

  const tab = ({ href, label, icon: Icon, match }: Tab) => {
    const active = match.some((m) => (m === "/" ? path === "/" : path.startsWith(m)));
    return (
      <Link
        key={href}
        href={href}
        data-tour={`nav-${href}`}
        aria-current={active ? "page" : undefined}
        className={`press flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] leading-none ${
          active ? "font-semibold text-accent" : "font-medium text-muted"
        }`}
      >
        <Icon size={23} strokeWidth={active ? 2.4 : 1.9} />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  };

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-40 print:hidden">
        <NowBar />
        <nav aria-label={t("Main")} className="app-tabbar" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="mx-auto flex h-16 max-w-xl items-stretch px-1">
            {tabs.slice(0, 2).map(tab)}
            <div className="flex w-17 shrink-0 items-center justify-center">
              <button
                className="press flex h-12 w-12 items-center justify-center rounded-[18px] bg-accent text-accent-fg shadow-[0_6px_16px_color-mix(in_srgb,var(--accent)_38%,transparent)]"
                onClick={() => setAdding(true)}
                aria-label={t("Add")}
                data-tour="quick-add"
              >
                <Plus size={26} strokeWidth={2.5} />
              </button>
            </div>
            {tabs.slice(2).map(tab)}
          </div>
        </nav>
      </div>
      {you && <YouSheet onClose={() => setYou(false)} />}
      {adding && <QuickAdd onClose={() => setAdding(false)} />}
    </>
  );
}

/** iPhones lay the keyboard over the page: --kb is how much it covers, so sheets can sit above it. */
function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const set = () => {
      // Pinch-zooming makes the visible part smaller too; that isn't a keyboard.
      const covered = vv.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--kb", `${covered > 80 ? Math.round(covered) : 0}px`);
    };
    vv.addEventListener("resize", set);
    vv.addEventListener("scroll", set);
    return () => {
      vv.removeEventListener("resize", set);
      vv.removeEventListener("scroll", set);
      root.style.removeProperty("--kb");
    };
  }, []);
}

/** The running timer (or your study room), like the player of a music app. Tap it for focus mode. */
function NowBar() {
  const { mode, running, left, total, state, stopwatch, setFocusMode, toggle, stop, room, flow, focusMode } =
    useTimer();
  const paused = useTimerPaused();
  const sw = mode === "stopwatch";
  const ticking = sw ? stopwatch.running : running;
  const started = ticking || paused || !!state.link || !!room || (sw ? stopwatch.elapsed > 0 : !!state.startedAt);
  const show = started && !focusMode;
  useEffect(() => {
    if (!show) return;
    document.documentElement.style.setProperty("--nowbar", "60px");
    return () => void document.documentElement.style.removeProperty("--nowbar");
  }, [show]);
  if (!show) return null;
  const rest = flow.away || (!sw && state.phase !== "focus");
  const label = room?.name ?? state.link?.label ?? (rest ? t("Break") : sw ? t("Stopwatch") : t("Focus"));
  const time = flow.away ? t("Break") : sw ? formatHM(stopwatch.elapsed) : formatClock(left);
  const btn = "press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20";
  return (
    <div className="mx-2 mb-2">
      <div
        className="relative flex h-13 items-center gap-1 overflow-hidden rounded-2xl pr-1.5 text-white shadow-lg transition-colors duration-500"
        style={{
          backgroundColor: paused
            ? "var(--paused-block)"
            : `color-mix(in srgb, ${rest ? "var(--st-ready)" : "var(--accent)"} 82%, black)`,
        }}
      >
        <button
          className="flex h-full min-w-0 flex-1 items-center gap-3 pl-4 text-left"
          onClick={() => setFocusMode(true)}
        >
          {paused ? (
            <PauseBars />
          ) : (
            <span className={`h-2 w-2 shrink-0 rounded-full bg-white ${ticking ? "animate-pulse" : "opacity-50"}`} />
          )}
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {paused && <b>{t("Paused")} · </b>}
            {label}
          </span>
          <span className={`app-title shrink-0 pr-2 text-lg font-semibold tabular-nums ${paused ? "pause-blink" : ""}`}>
            {time}
          </span>
        </button>
        {!room && (
          <>
            <button
              className={`${btn} ${paused ? "bg-white! text-(--paused-block)!" : ""}`}
              onClick={toggle}
              aria-label={ticking ? t("Pause") : paused ? t("Resume") : t("Start")}
            >
              {ticking ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
            <button className={btn} onClick={stop} aria-label={t("Stop and save")}>
              <Square size={14} fill="currentColor" />
            </button>
          </>
        )}
        {!sw && !flow.away && total > 0 && (
          <span
            className="absolute bottom-0 left-0 h-[3px] bg-white/70"
            style={{ width: `${Math.min(100, Math.max(0, (1 - left / total) * 100))}%` }}
          />
        )}
      </div>
    </div>
  );
}

/** You: your week in short, and the pages and buttons that don't need a place in the tab bar. */
function YouSheet({ onClose }: { onClose: () => void }) {
  const { user, profile, setProfile, signOut, sessions, tasks, contexts, blocks } = useData();
  const router = useRouter();
  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  const dark = THEMES.find((x) => x.id === profile?.theme)?.mode === "dark";
  const days = streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days;
  return (
    <Modal title={t("You")} onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <UserAvatar size={52} />
        <div className="min-w-0">
          <div className="app-title truncate text-lg font-semibold">{user?.name ?? user?.email}</div>
          <div className="truncate text-sm text-muted">
            {t("{time} this week", { time: formatMinutes(weekMinutes(sessions)) })} ·{" "}
            {days === 1 ? t("1 day streak") : t("{n} day streak", { n: days })}
          </div>
        </div>
      </div>
      <RowCard className="mb-3 bg-hover/50!">
        <MenuRow icon={<BarChart3 size={17} />} label={t("Stats")} onClick={() => go("/stats")} />
        <MenuRow icon={<Settings size={17} />} label={t("Settings")} onClick={() => go("/settings")} />
        <MenuRow
          icon={<Search size={17} />}
          label={t("Search everything")}
          onClick={() => {
            onClose();
            window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
          }}
        />
        <MenuRow
          icon={dark ? <Sun size={17} /> : <Moon size={17} />}
          label={dark ? t("Switch to light") : t("Switch to dark")}
          onClick={() => setProfile({ theme: dark ? "light" : "dark" })}
        />
      </RowCard>
      <RowCard className="bg-hover/50!">
        <MenuRow icon={<ShieldCheck size={17} />} label={t("Privacy policy")} onClick={() => go("/privacypolicy")} />
        <MenuRow danger icon={<LogOut size={17} />} label={t("Sign out")} onClick={signOut} />
      </RowCard>
    </Modal>
  );
}
