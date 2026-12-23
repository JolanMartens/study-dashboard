import type { PublicProfile, StudyRoom } from "./backend";

/** Friends count as online for 12 minutes after their app last said so (an open app does every 10, see beat.ts). */
export const ONLINE_MS = 12 * 60000;

/** Their own focus timer or stopwatch is running. */
export function isStudying(p: PublicProfile, now: number) {
  return !!p.studying && new Date(p.studying.until).getTime() > now;
}

export function isOnline(p: PublicProfile, now: number) {
  return typeof p.seen === "number" && now - p.seen < ONLINE_MS;
}

/**
 * Someone whose page is asleep or closed stops sending signs of life, but they're still in the study room until they
 * press Leave. They keep counting as in the room for this long (a forgotten room doesn't stay forever).
 */
export const ROOM_STAY_MS = 12 * 3600000;

/** A timer that counts up stops adding to the leaderboard after this long (a forgotten one doesn't go on forever). */
export const LIVE_MAX_MS = 12 * 3600000;

/** In a study room, also while they're not looking at the page. */
export function isInRoom(p: PublicProfile, now: number) {
  return !!p.inRoom && typeof p.seen === "number" && now - p.seen < ROOM_STAY_MS;
}

/**
 * In a Pomodoro room but not looking: their profile stopped following the timer, so whether it's focus or a break
 * now is unknown. (A free timer just counts up, so that one stays right.)
 */
export function isRoomTimerUnknown(p: PublicProfile, now: number) {
  return !!p.inRoom && p.inRoom.phase !== "free" && !isOnline(p, now);
}

/** A friend in the same room as you: what they're up to comes from the live room instead of their own profile. */
export function withLiveRoom(p: PublicProfile, room: StudyRoom | null, now: number): PublicProfile {
  const m = room?.members[p.uid];
  if (!room || !m || now - m.seen >= ROOM_STAY_MS) return p;
  const counting = !!room.ends_at && room.phase !== "break";
  return {
    ...p,
    seen: now,
    inRoom: {
      name: room.name,
      phase: room.phase,
      running: !!room.ends_at,
      away: !!m.away,
      since: counting ? (room.phase === "free" ? room.ends_at! : room.ends_at! - room.focus * 60000) : null,
      course: p.inRoom?.course ?? null,
    },
  };
}
