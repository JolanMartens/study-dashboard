import { BarChart3, BookOpen, CalendarCheck, CalendarDays, LayoutDashboard, Settings, Sun, Users } from "lucide-react";
import type { Profile } from "@/lib/types";

/** Stats sits as an icon in the top right (and under More on phones). */
export const STATS = { href: "/stats", label: "Stats", icon: BarChart3 };
export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/day", label: "My Day", icon: Sun },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/exams", label: "Exams", icon: CalendarCheck },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Dashboard and Settings always stay, so you can always get home and turn tabs back on. */
export const FIXED_TABS = ["/", "/settings"];

/** Is this tab shown in the top bar (and the phone tab bar)? Hidden pages still open from Ctrl K or a link. */
export const tabShown = (profile: Profile | null | undefined, href: string) =>
  FIXED_TABS.includes(href) || !(profile?.hidden_tabs ?? []).includes(href);
