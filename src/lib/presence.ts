import type { PublicProfile } from "./backend";

/** Friends count as online for 5 minutes after their app last said so (an open app does every 2 minutes). */
export const ONLINE_MS = 5 * 60000;

/** Their own focus timer or stopwatch is running. */
export function isStudying(p: PublicProfile, now: number) {
  return !!p.studying && new Date(p.studying.until).getTime() > now;
}

export function isOnline(p: PublicProfile, now: number) {
  return typeof p.seen === "number" && now - p.seen < ONLINE_MS;
}

/** In a study room, with the app still open (a closed app leaves the room in the profile). */
export function isInRoom(p: PublicProfile, now: number) {
  return !!p.inRoom && isOnline(p, now);
}
