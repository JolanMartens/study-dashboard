"use client";

/**
 * Small values shared by every window of the app in this browser (localStorage). Windows that keep their own copy
 * in memory overwrite each other's; so read here right before you change something, and listen for changes.
 */

/** Used when localStorage isn't allowed: this window still works, only on its own. */
const memory = new Map<string, string>();

export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function writeRaw(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
}

export function readShared<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(readRaw(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export const writeShared = (key: string, value: unknown) => writeRaw(key, JSON.stringify(value));

/**
 * Calls back when another window changed one of these keys. Read the key again in there instead of using the
 * event's value: then two windows that wrote at the same moment end up with the same thing.
 */
export function onSharedChange(keys: string[], cb: (key: string) => void) {
  const on = (e: StorageEvent) => e.key && keys.includes(e.key) && cb(e.key);
  window.addEventListener("storage", on);
  return () => window.removeEventListener("storage", on);
}
