import { readShared, writeShared } from "./tabStore";

/*
 * Where the database reads and writes come from. Google only shows totals for an app like this one, so every browser
 * counts its own per feature and adds them to one shared total per day (usage/{day}), at most once an hour. The totals
 * hold numbers only, never who they came from. See them at /usage.
 *
 * It's an estimate: what the notification job and the Firebase console use isn't in it.
 */

/** What reads or writes. The names are saved in the totals, so renaming one starts it from zero. */
export type UsageSource =
  | "open-profile"
  | "open-changes"
  | "open-full"
  | "open-check"
  | "friends"
  | "online"
  | "friend-requests"
  | "room"
  | "room-here"
  | "room-timer"
  | "room-me"
  | "share"
  | "settings"
  | "kairos"
  | "usage"
  | `save-${string}`;

export type UsageCounts = Record<string, number>;
/** One day of everyone's totals: reads and writes per source. */
export type UsageDay = { day: string; r: UsageCounts; w: UsageCounts };

const STORE = "usage-count";
const SEND_EVERY_MS = 3600_000;
/** Counts that couldn't be sent for this long are dropped. */
const KEEP_DAYS = 7;

type Tally = Record<string, { r: UsageCounts; w: UsageCounts }>;
type Stored = { sentAt: number; days: Tally };

const pacific = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** Google's day ("YYYY-MM-DD"): the free quota starts again at midnight Pacific time, 9:00 in Belgium. */
export function usageDay(daysAgo = 0): string {
  const d = new Date(`${pacific.format(new Date())}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const read = () => {
  const v = readShared<Stored | null>(STORE, null);
  return v?.days ? v : { sentAt: Date.now(), days: {} };
};

function add(into: Tally, from: Tally) {
  for (const [day, counts] of Object.entries(from)) {
    const d = (into[day] ??= { r: {}, w: {} });
    for (const kind of ["r", "w"] as const) {
      for (const [k, n] of Object.entries(counts[kind])) d[kind][k] = (d[kind][k] ?? 0) + n;
    }
  }
}

let send: ((day: UsageDay) => Promise<void>) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** How the counts get to the database (set by the Firebase backend). */
export function onUsageSend(fn: (day: UsageDay) => Promise<void>) {
  send = fn;
}

function count(kind: "r" | "w", source: UsageSource, n: number) {
  if (n <= 0 || typeof window === "undefined") return;
  const v = read();
  add(v.days, { [usageDay()]: { r: {}, w: {}, [kind]: { [source]: n } } });
  writeShared(STORE, v);
  if (Date.now() - v.sentAt >= SEND_EVERY_MS || Date.now() < v.sentAt) {
    // A moment later, so what belongs together goes out together.
    timer ??= setTimeout(() => {
      timer = null;
      void sendUsage();
    }, 10_000);
  }
}
export const countReads = (source: UsageSource, n = 1) => count("r", source, n);
export const countWrites = (source: UsageSource, n = 1) => count("w", source, n);

/** Adds this browser's counts to the shared totals. */
export async function sendUsage(): Promise<void> {
  if (!send) return;
  const { days } = read();
  // Taken out before sending, so another window can't send the same counts.
  writeShared(STORE, { sentAt: Date.now(), days: {} } satisfies Stored);
  const oldest = usageDay(KEEP_DAYS);
  for (const [day, counts] of Object.entries(days)) {
    if (day < oldest) continue;
    try {
      await send({ day, ...counts });
    } catch (e) {
      // Offline, or the security rules aren't published yet: keep them for the next time.
      console.warn("Could not save the usage counts:", e);
      const v = read();
      add(v.days, { [day]: counts });
      writeShared(STORE, v);
    }
  }
}
