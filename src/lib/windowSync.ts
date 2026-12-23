import type { Profile } from "./types";
import type { WriteOp } from "./backend";

/*
 * Other windows of the app in this browser hear about every change you make, so they all show the same thing without
 * asking the database. Only the window where you made the change saves it.
 */
export type WindowNews = { uid: string; ops?: WriteOp[]; profile?: Partial<Profile> };

let channel: BroadcastChannel | null | undefined;
function open() {
  if (channel === undefined) {
    channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("study-dashboard-changes");
  }
  return channel;
}

export function tellWindows(news: WindowNews) {
  try {
    open()?.postMessage(news);
  } catch {
    // Something that can't be copied: the other windows see it after a refresh, like before.
  }
}

/** Calls back with what another window changed (never with this window's own changes). */
export function onWindowNews(cb: (news: WindowNews) => void) {
  const c = open();
  if (!c) return () => {};
  const on = (e: MessageEvent<WindowNews>) => cb(e.data);
  c.addEventListener("message", on);
  return () => c.removeEventListener("message", on);
}
