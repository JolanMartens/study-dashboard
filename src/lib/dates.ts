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
  if (n < 0) return { label: n === -1 ? "Overdue · yesterday" : `Overdue · ${-n} days`, tone: "overdue" };
  if (n === 0) return { label: "Today", tone: "today" };
  if (n === 1) return { label: "Tomorrow", tone: "tomorrow" };
  if (n < 7) return { label: parseISO(s).toLocaleDateString("en-GB", { weekday: "long" }), tone: "soon" };
  return { label: parseISO(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), tone: "later" };
}

export function shortDate(s: string) {
  return parseISO(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function uid() {
  return crypto.randomUUID();
}
