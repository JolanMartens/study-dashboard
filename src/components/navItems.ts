import { BarChart3, BookOpen, CalendarCheck, CalendarDays, LayoutDashboard, Settings, Sun, Users } from "lucide-react";
import type { Profile } from "@/lib/types";

/** Stats and Settings sit as icons in the top right (and in the phone tab bar's More sheet). */
export const STATS = { href: "/stats", label: "Stats", icon: BarChart3 };
export const SETTINGS = { href: "/settings", label: "Settings", icon: Settings };
export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/day", label: "My Day", icon: Sun },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/exams", label: "Exams", icon: CalendarCheck },
  { href: "/friends", label: "Friends", icon: Users },
];

/** Dashboard and Settings always stay, so you can always get home and turn tabs back on. */
export const FIXED_TABS = ["/", "/settings"];

/** Is this tab shown in the top bar (and the phone tab bar)? Hidden pages still open from Ctrl K or a link. */
export const tabShown = (profile: Profile | null | undefined, href: string) =>
  FIXED_TABS.includes(href) || !(profile?.hidden_tabs ?? []).includes(href);
