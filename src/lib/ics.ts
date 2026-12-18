import { t } from "@/lib/i18n";
/**
 * A small iCalendar (.ics) reader: enough for timetable exports such as TimeEdit,
 * Google Calendar and Outlook. It understands single events, all-day events,
 * time zones (TZID), and simple weekly/daily repeats (RRULE with UNTIL, COUNT,
 * INTERVAL and BYDAY) with EXDATE exceptions.
 */

export interface CalEvent {
  uid: string;
  title: string;
  location: string;
  description: string;
  start: Date;
  end: Date;
  allDay: boolean;
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

function unfold(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
}

function parseLine(line: string): Prop | null {
  // NAME;PARAM=VALUE;PARAM="VALUE":value  (a colon inside quotes is not the separator)
  let inQuote = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ":" && !inQuote) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of head.slice(1)) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: head[0].toUpperCase(), params, value: line.slice(colon + 1) };
}

function unescapeText(v: string) {
  return v
    .replace(/\\n/gi, "\n")
    .replace(/\\([,;\\])/g, "$1")
    .trim();
}

/** The UTC time for a wall-clock time in a given IANA time zone. */
function zonedToDate(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const offsetAt = (t: number) => {
      const parts = Object.fromEntries(fmt.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
      const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
      return asUtc - t;
    };
    let t = guess - offsetAt(guess);
    t = guess - offsetAt(t); // second pass handles the switch to/from summer time
    return new Date(t);
  } catch {
    return new Date(y, mo - 1, d, h, mi, s); // unknown zone: use local time
  }
}

interface Wall {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  /** "utc", an IANA zone, or "" for floating (local) time. */
  zone: string;
}

function wallToDate(w: Wall): Date {
  if (w.zone === "utc") return new Date(Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s));
  if (w.zone) return zonedToDate(w.y, w.mo, w.d, w.h, w.mi, w.s, w.zone);
  return new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
}

function parseDate(p: Prop): { date: Date; allDay: boolean; wall: Wall } | null {
  const v = p.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (h === undefined || p.params.VALUE === "DATE") {
    const wall = { y: +y, mo: +mo, d: +d, h: 0, mi: 0, s: 0, zone: "" };
    return { date: wallToDate(wall), allDay: true, wall };
  }
  const wall = { y: +y, mo: +mo, d: +d, h: +h, mi: +mi, s: +(s ?? 0), zone: z ? "utc" : (p.params.TZID ?? "") };
  return { date: wallToDate(wall), allDay: false, wall };
}

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/**
 * Expands an event with an RRULE into the occurrences that touch [from, to).
 * Repeats keep the wall-clock time of the event's own time zone, so a 10:00
 * class stays at 10:00 after the switch to winter time.
 */
function expand(ev: CalEvent, wall: Wall, rrule: string, exdates: number[], from: Date, to: Date): CalEvent[] {
  const rule = Object.fromEntries(
    rrule.split(";").map((kv) => {
      const [k, v] = kv.split("=");
      return [k.toUpperCase(), v ?? ""];
    }),
  );
  const freq = rule.FREQ;
  if (freq !== "WEEKLY" && freq !== "DAILY") return ev.start < to && ev.end > from ? [ev] : [];
  const interval = Math.max(1, parseInt(rule.INTERVAL || "1", 10));
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : Infinity;
  const until = rule.UNTIL ? parseDate({ name: "UNTIL", params: {}, value: rule.UNTIL })?.date : undefined;
  // Calendar-day arithmetic on the event's own date (in UTC, so no daylight-saving jumps).
  const base = Date.UTC(wall.y, wall.mo - 1, wall.d);
  const baseDow = new Date(base).getUTCDay();
  const byDay =
    freq === "WEEKLY" && rule.BYDAY ? rule.BYDAY.split(",").map((c) => DAY_CODES.indexOf(c.slice(-2))) : [baseDow];
  const weekStart = base - ((baseDow + 6) % 7) * 86400000;
  const dur = ev.end.getTime() - ev.start.getTime();
  const out: CalEvent[] = [];
  let n = 0;
  for (let i = 0; i < 800 && n < count; i++) {
    const dayMs = base + i * 86400000;
    const day = new Date(dayMs);
    let ok: boolean;
    if (freq === "DAILY") ok = i % interval === 0;
    else {
      const weeks = Math.floor((dayMs - weekStart) / (7 * 86400000));
      ok = weeks % interval === 0 && byDay.includes(day.getUTCDay());
    }
    if (!ok) continue;
    const start = wallToDate({ ...wall, y: day.getUTCFullYear(), mo: day.getUTCMonth() + 1, d: day.getUTCDate() });
    if ((until && start > until) || start >= to) break;
    n++;
    if (exdates.some((x) => Math.abs(x - start.getTime()) < 60000)) continue;
    const end = new Date(start.getTime() + dur);
    if (end > from) out.push({ ...ev, uid: `${ev.uid}@${start.getTime()}`, start, end });
  }
  return out;
}

/** All events from an .ics file that touch [from, to). */
export function parseICS(text: string, from: Date, to: Date): CalEvent[] {
  const lines = unfold(text);
  const events: CalEvent[] = [];
  let cur: Prop[] | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = [];
    else if (line === "END:VEVENT") {
      if (cur) {
        const get = (n: string) => cur!.find((p) => p.name === n);
        const s = get("DTSTART") && parseDate(get("DTSTART")!);
        if (s) {
          const e = get("DTEND") ? parseDate(get("DTEND")!) : null;
          let end = e?.date;
          if (!end) {
            const dur = get("DURATION")?.value.match(/PT?(?:(\d+)H)?(?:(\d+)M)?/);
            end = new Date(
              s.date.getTime() + (dur ? (+(dur[1] ?? 0) * 60 + +(dur[2] ?? 0)) * 60000 : s.allDay ? 86400000 : 3600000),
            );
          }
          const ev: CalEvent = {
            uid: get("UID")?.value ?? `${s.date.getTime()}-${events.length}`,
            title: unescapeText(get("SUMMARY")?.value ?? t("(no title)")),
            location: unescapeText(get("LOCATION")?.value ?? ""),
            description: unescapeText(get("DESCRIPTION")?.value ?? ""),
            start: s.date,
            end,
            allDay: s.allDay,
          };
          const rrule = get("RRULE")?.value;
          if (get("STATUS")?.value === "CANCELLED") {
            // skip
          } else if (rrule) {
            const ex = cur
              .filter((p) => p.name === "EXDATE")
              .flatMap((p) => p.value.split(",").map((v) => parseDate({ ...p, value: v })?.date.getTime() ?? 0));
            events.push(...expand(ev, s.wall, rrule, ex, from, to));
          } else if (ev.start < to && ev.end > from) {
            events.push(ev);
          }
        }
      }
      cur = null;
    } else if (cur) {
      const p = parseLine(line);
      if (p) cur.push(p);
    }
  }
  return events.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Accepts webcal:// links too (calendar apps use them for subscriptions). */
export function normalizeFeedUrl(url: string) {
  const u = url.trim();
  return u.replace(/^webcals?:\/\//i, "https://");
}
