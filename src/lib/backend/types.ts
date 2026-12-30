import type { Profile } from "../types";
import type { KairosTest, KairosTester } from "../kairos";
import type { RoomMe } from "../roomMe";
import type { UsageDay } from "../usage";
import type { WidgetFeed } from "../widgetFeed";

export type TableName =
  | "contexts"
  | "years"
  | "terms"
  | "courses"
  | "chapters"
  | "tasks"
  | "widgets"
  | "sessions"
  | "images"
  | "exams"
  | "blocks"
  | "lessons";
export const TABLES: TableName[] = [
  "contexts",
  "years",
  "terms",
  "courses",
  "chapters",
  "tasks",
  "widgets",
  "sessions",
  "images",
  "exams",
  "blocks",
  "lessons",
];

/** A course with its chapters, shared through a code so friends don't have to retype it. */
export interface SharedCourse {
  owner: string;
  ownerName: string;
  name: string;
  icon: string;
  color: string;
  chapters: string[];
  /** Lessons with their date (MM-DD) and the chapters they cover (indexes into chapters). Older codes have none. */
  lessons?: SharedLesson[];
  created_at: string;
  /** "exams" for a shared exam schedule (exam days only, no study plan). */
  kind?: "course" | "exams";
  exams?: SharedExam[];
}

export interface SharedLesson {
  title: string;
  date?: string | null;
  chapters?: number[];
}

export interface SharedExam {
  course: string;
  /** The course's icon (Friends tab). Older profiles and shared schedules have none. */
  icon?: string;
  date: string;
  time?: string;
  location?: string;
}

/** What friends can see about you when you turn on sharing (Friends tab). */
export interface PublicProfile {
  uid: string;
  name: string;
  photoURL: string | null;
  /** Set while your focus timer runs. */
  studying: { course: string | null; since: string; until: string } | null;
  weekMinutes: number;
  todayMinutes: number;
  /** Time on a running timer that isn't in the minutes above yet, so the leaderboard moves while they study. */
  live?: LiveTime[];
  streak: number;
  /** The semester the courses below are from (the one you're in now). Older profiles have none. */
  term?: string | null;
  courses: {
    name: string;
    icon: string;
    total: number;
    ready: number;
    mastered: number;
    /** Only for courses where you track lessons. */
    lessons?: { total: number; done: number; reviewed: number } | null;
  }[];
  /** Upcoming exam dates, only if you turned that on. */
  exams?: SharedExam[];
  /** A study room you invited some friends to (their uids in `to`). */
  room?: { code: string; name: string; to: string[] } | null;
  /** The study room you're in right now (friends see it under "Studying right now" while you're online). */
  inRoom?: RoomStatus | null;
  /** Last sign of life (ms): refreshed every couple of minutes while the app is open, so friends see you're online. */
  seen?: number;
  updated_at: string;
}

/** Study time that isn't saved yet: `ms`, plus the time since `since` (up to `until`) while it's counting. */
export interface LiveTime {
  ms: number;
  since: number | null;
  until: number | null;
  /** The days `ms` was studied on. Older versions of the app don't send it. */
  days?: { date: string; ms: number }[];
}

/** What friends see about the study room you're in. */
export interface RoomStatus {
  name: string;
  phase: "focus" | "break" | "free";
  /** The room's timer is running. */
  running: boolean;
  /** On a personal break. */
  away: boolean;
  /** When the running focus block or free timer started (ms); null while paused or on a break. */
  since: number | null;
  /** The course you're working on in the room, if any. */
  course: string | null;
  /** Only while the room is public: its code, so friends get a Join button. */
  code?: string;
}

/** A study room: friends share one focus timer (Friends tab). Lives at rooms/{code}. */
export interface StudyRoom {
  owner: string;
  name: string;
  /** Minutes of focus and of break. */
  focus: number;
  brk: number;
  /**
   * "free" is the free timer (a shared stopwatch that counts up). It reuses the same fields, so rooms
   * need no new database rules: ends_at is the moment the stopwatch read 0:00 (elapsed = now - ends_at)
   * and remaining is the seconds counted while paused.
   */
  phase: "focus" | "break" | "free";
  /** When the running phase ends (ms since 1970); null while paused. For "free", see phase. */
  ends_at: number | null;
  /** Seconds left while paused (seconds counted, for "free"). */
  remaining: number;
  /** Finished focus rounds; for "free", goes up by one each time someone stops and saves. */
  round: number;
  members: Record<string, RoomMember>;
  created_at: string;
}
export interface RoomMember {
  name: string;
  photoURL: string | null;
  /** Last sign of life (ms); people count as here for 2 minutes after it. */
  seen: number;
  /** On a personal break: the room's timer keeps going, but this person's time isn't counted. */
  away?: boolean;
  /**
   * On the owner only: the room is public (see isPublicRoom). It's kept here and not on the room itself, so it needs
   * no new database rules; without it (every older room) the room is private.
   */
  open?: boolean;
}

/** Friends of the people in a public room can join it without a code. */
export const isPublicRoom = (room: StudyRoom) => !!room.members[room.owner]?.open;

export type Row = { id: string } & Record<string, unknown>;

export interface AppUser {
  uid: string;
  email: string | null;
  name: string | null;
  photoURL: string | null;
}

export type WriteOp =
  | { kind: "set"; table: TableName; row: Row }
  | { kind: "update"; table: TableName; id: string; patch: Record<string, unknown> }
  | { kind: "delete"; table: TableName; id: string };

/** Everything the app needs from a backend. Implemented by Firebase and by demo mode. */
export interface Backend {
  onAuth(cb: (user: AppUser | null) => void): () => void;
  signInWithGoogle(): Promise<void>;
  signInWithEmail(email: string, password: string): Promise<void>;
  signUpWithEmail(name: string, email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;

  loadAll(uid: string): Promise<{ profile: Profile | null; tables: Record<TableName, Row[]> }>;
  saveProfile(uid: string, patch: Partial<Profile>): Promise<void>;
  /** Applies several writes together (all succeed or all fail). */
  write(uid: string, ops: WriteOp[]): Promise<void>;

  shareCourse(course: SharedCourse): Promise<string>;
  getSharedCourse(code: string): Promise<SharedCourse | null>;
  /** Saves what your private widget link shows; null turns the link off. */
  saveWidgetFeed(uid: string, id: string, feed: WidgetFeed | null): Promise<void>;
  /**
   * null removes your public profile (stops sharing). `keep`: fields that stay as they are in the database, because
   * another device knows better (they're only filled in when there's no profile yet).
   */
  savePublicProfile(
    uid: string,
    profile: PublicProfile | null,
    keep?: readonly (keyof PublicProfile)[],
  ): Promise<void>;
  getPublicProfiles(uids: string[]): Promise<PublicProfile[]>;
  /** Updates only `seen` on your public profile (does nothing if it doesn't exist, e.g. sharing is off). */
  touchPublicProfile(uid: string, seen: number): Promise<void>;
  /** Live updates of friends' public profiles (room invites show up within a second or two). */
  watchPublicProfiles(uids: string[], cb: (profiles: PublicProfile[]) => void): () => void;
  /** Tells someone you added them as a friend, so they get you back without typing your code. */
  sendFriendRequest(from: string, to: string): Promise<void>;
  /** People who added you since last time (their friend codes); each note is removed once read. */
  takeFriendRequests(uid: string): Promise<string[]>;

  /** Study rooms */
  createRoom(room: StudyRoom): Promise<string>;
  watchRoom(code: string, cb: (room: StudyRoom | null) => void, onError: (e: Error) => void): () => void;
  /** The room as it is on the server right now (never this browser's copy). */
  getRoom(code: string): Promise<StudyRoom | null>;
  /** Changes timer fields. */
  updateRoom(code: string, patch: Partial<Omit<StudyRoom, "members" | "owner" | "created_at">>): Promise<void>;
  /** Adds, refreshes or (with null) removes one member. */
  setRoomMember(code: string, uid: string, member: RoomMember | null): Promise<void>;
  /**
   * Changes only these fields of someone in the room; undefined removes a field. Does nothing for someone who left, and
   * fails without a connection: a device that wakes up later must not put you back in the room.
   */
  patchRoomMember(code: string, uid: string, patch: Partial<RoomMember>): Promise<void>;
  /** Moves to the next phase, but only if nobody else did already (checks ends_at). */
  advanceRoom(code: string, expectedEndsAt: number, patch: Partial<StudyRoom>): Promise<void>;
  deleteRoom(code: string): Promise<void>;
  /** Your own side of the room you're in (only you can read it), live from all your devices. */
  watchRoomMe(uid: string, cb: (me: RoomMe | null) => void, onError: (e: Error) => void): () => void;
  /**
   * Changes it based on what's on the server right now, so two devices never both do the same thing. `change` can run
   * again when another device was just first; null changes nothing. Fails without a connection.
   */
  changeRoomMe(uid: string, change: (me: RoomMe | null) => RoomMe | null): Promise<void>;
  /** Overwrites it; without a connection it's sent later. */
  saveRoomMe(uid: string, me: RoomMe): Promise<void>;

  /** Everyone's reads and writes per feature on these days (see lib/usage.ts). */
  getUsage(days: string[]): Promise<UsageDay[]>;

  /** Your sign-up for the Kairos test (see lib/kairos.ts). Fails while the newest database rules aren't published. */
  getKairosTest(uid: string): Promise<KairosTest | null>;
  /** Signs up (again) with this address; null takes you off the list. */
  saveKairosTest(uid: string, email: string | null): Promise<void>;
  /** Everyone who signed up, first come first. Only works for the site's owner. */
  listKairosTests(): Promise<KairosTester[]>;
  /** Gives these people the install link; the notification job sends the push. Only works for the site's owner. */
  inviteKairos(uids: string[], link: string): Promise<void>;

  /** How the signed-in user proves it's them again before deleting the account. */
  reauthKind(): "google" | "password" | "none";
  /**
   * Deletes everything: all your data, your public profile, courses you shared, and the login itself.
   * `password` is needed for email accounts (Firebase asks you to sign in again before deleting).
   */
  deleteAccount(uid: string, opts: { password?: string; sharedCodes: string[] }): Promise<void>;
}
