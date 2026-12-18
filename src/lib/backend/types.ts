import type { Profile } from "../types";
import type { PlanSample } from "../smartPlan";

/** Shared smart auto-fill weights, at planner_model/global. */
export interface PlannerModel {
  w: number[];
  n: number;
  updated_at?: string;
}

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
  streak: number;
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
  updated_at: string;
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
}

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
  /** A short-lived login token for this site's own server routes (null when signed out or in demo mode). */
  idToken(): Promise<string | null>;

  loadAll(uid: string): Promise<{ profile: Profile | null; tables: Record<TableName, Row[]> }>;
  saveProfile(uid: string, patch: Partial<Profile>): Promise<void>;
  /** Applies several writes together (all succeed or all fail). */
  write(uid: string, ops: WriteOp[]): Promise<void>;

  shareCourse(course: SharedCourse): Promise<string>;
  getSharedCourse(code: string): Promise<SharedCourse | null>;
  /** null removes your public profile (stops sharing). */
  savePublicProfile(uid: string, profile: PublicProfile | null): Promise<void>;
  getPublicProfiles(uids: string[]): Promise<PublicProfile[]>;
  /** Live updates of friends' public profiles (room invites show up within a second or two). */
  watchPublicProfiles(uids: string[], cb: (profiles: PublicProfile[]) => void): () => void;
  /** Tells someone you added them as a friend, so they get you back without typing your code. */
  sendFriendRequest(from: string, to: string): Promise<void>;
  /** People who added you since last time (their friend codes); each note is removed once read. */
  takeFriendRequests(uid: string): Promise<string[]>;

  /** Study rooms */
  createRoom(room: StudyRoom): Promise<string>;
  watchRoom(code: string, cb: (room: StudyRoom | null) => void, onError: (e: Error) => void): () => void;
  /** Changes timer fields. */
  updateRoom(code: string, patch: Partial<Omit<StudyRoom, "members" | "owner" | "created_at">>): Promise<void>;
  /** Adds, refreshes or (with null) removes one member. */
  setRoomMember(code: string, uid: string, member: RoomMember | null): Promise<void>;
  /** Moves to the next phase, but only if nobody else did already (checks ends_at). */
  advanceRoom(code: string, expectedEndsAt: number, patch: Partial<StudyRoom>): Promise<void>;
  deleteRoom(code: string): Promise<void>;

  /** Smart auto-fill: the shared weights (average of everyone's), or null when nobody shared yet. */
  getPlannerModel(): Promise<PlannerModel | null>;
  /** Saves an anonymous plan and nudges the shared weights by `delta` (both best-effort). */
  contributePlanner(sample: PlanSample | null, delta: number[] | null): Promise<void>;

  /** How the signed-in user proves it's them again before deleting the account. */
  reauthKind(): "google" | "password" | "none";
  /**
   * Deletes everything: all your data, your public profile, courses you shared, and the login itself.
   * `password` is needed for email accounts (Firebase asks you to sign in again before deleting).
   */
  /** afterReauth runs once you've proven it's you, before anything is deleted (used to delete your pictures). */
  deleteAccount(
    uid: string,
    opts: { password?: string; sharedCodes: string[]; afterReauth?: () => Promise<void> },
  ): Promise<void>;
}
