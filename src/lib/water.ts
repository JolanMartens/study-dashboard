"use client";

/**
 * The water reminder's clock (the settings and glasses live on the widget). It only runs while you study, and every
 * window of the app in this browser shares it, so two open windows don't remind you twice.
 */

import { useMemo, useSyncExternalStore } from "react";
import { onSharedChange, readRaw, writeShared } from "./tabStore";

const KEY = "water-reminder";

export interface WaterClock {
  /** Study time (ms) counted before `since`. */
  acc: number;
  /** Counting since (ms), while you study. */
  since: number | null;
  /** You were reminded and haven't had a glass yet. */
  due: boolean;
}
const EMPTY: WaterClock = { acc: 0, since: null, due: false };

const listeners = new Set<() => void>();
function parse(raw: string | null): WaterClock {
  try {
    return (JSON.parse(raw ?? "null") as WaterClock | null) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}
const read = () => parse(readRaw(KEY));
function write(next: WaterClock) {
  writeShared(KEY, next);
  listeners.forEach((l) => l());
}

export function useWaterClock(): WaterClock {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const off = onSharedChange([KEY], l);
      return () => {
        listeners.delete(l);
        off();
      };
    },
    () => readRaw(KEY),
    () => null,
  );
  return useMemo(() => parse(raw), [raw]);
}

/** When the next reminder comes if you keep studying (ms), or null while you don't. */
export const waterDueAt = (c: WaterClock, everyMs: number) => (c.since === null ? null : c.since + everyMs - c.acc);

export function resumeWater() {
  const c = read();
  if (c.since === null) write({ ...c, since: Date.now() });
}

/** You stopped studying: keep the time so far, for when you go on. */
export function pauseWater(everyMs: number) {
  const c = read();
  if (c.since === null) return;
  const total = c.acc + Date.now() - c.since;
  // Past the reminder means the app was closed in between: then you get it a minute into your next session.
  const acc = total < everyMs ? total : Math.max(0, everyMs - 60000);
  write({ ...c, acc, since: null });
}

/** Back to zero: you had a glass, or the reminders are off. */
export function resetWater(stop = false) {
  const c = read();
  const since = c.since === null || stop ? null : Date.now();
  if (c.acc || c.due || c.since !== since) write({ acc: 0, since, due: false });
}

/** Calls back if it's time, in only one of the open windows, and starts counting to the next one. */
export async function takeWaterReminder(everyMs: number, remind: () => void) {
  const run = () => {
    const c = read();
    const at = waterDueAt(c, everyMs);
    if (at === null || Date.now() < at) return;
    write({ acc: 0, since: Date.now(), due: true });
    remind();
  };
  if (navigator.locks) await navigator.locks.request(KEY, run);
  else run();
}
