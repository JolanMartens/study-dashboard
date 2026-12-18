import { dateLocale, t } from "@/lib/i18n";
// Dates are stored as "YYYY-MM-DD" and handled in the user's local time zone.
export function todayISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISO(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysUntil(s: string) {
  const ms = parseISO(s).getTime() - parseISO(todayISO()).getTime();
  return Math.round(ms / 86400000);
}

export type DueTone = "overdue" | "today" | "tomorrow" | "soon" | "later";

export function dueInfo(s: string): { label: string; tone: DueTone } {
  const n = daysUntil(s);
  if (n < 0)
    return { label: n === -1 ? t("Overdue · yesterday") : t("Overdue · {v} days", { v: -n }), tone: "overdue" };
  if (n === 0) return { label: t("Today"), tone: "today" };
  if (n === 1) return { label: t("Tomorrow"), tone: "tomorrow" };
  if (n < 7) return { label: parseISO(s).toLocaleDateString(dateLocale(), { weekday: "long" }), tone: "soon" };
  return { label: parseISO(s).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }), tone: "later" };
}

export function shortDate(s: string) {
  return parseISO(s).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
}

export function uid() {
  return crypto.randomUUID();
}
