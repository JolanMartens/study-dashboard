import type { Profile } from "../types";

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
  | "blocks";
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
];

/** A course with its chapters, shared through a code so friends don't have to retype it. */
export interface SharedCourse {
  owner: string;
  ownerName: string;
  name: string;
  icon: string;
  color: string;
  chapters: string[];
  created_at: string;
  /** "exams" for a shared exam schedule (exam days only, no study plan). */
  kind?: "course" | "exams";
  exams?: SharedExam[];
}

export interface SharedExam {
  course: string;
  date: string;
  time?: string;
  location?: string;
}

/** What friends can see about you when you turn on sharing (Social tab). */
export interface PublicProfile {
  uid: string;
  name: string;
  photoURL: string | null;
  /** Set while your focus timer runs. */
  studying: { course: string | null; since: string; until: string } | null;
  weekMinutes: number;
  todayMinutes: number;
  streak: number;
  courses: { name: string; icon: string; total: number; ready: number; mastered: number }[];
  /** Upcoming exam dates, only if you turned that on. */
  exams?: SharedExam[];
  updated_at: string;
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

  loadAll(uid: string): Promise<{ profile: Profile | null; tables: Record<TableName, Row[]> }>;
  saveProfile(uid: string, patch: Partial<Profile>): Promise<void>;
  /** Applies several writes together (all succeed or all fail). */
  write(uid: string, ops: WriteOp[]): Promise<void>;

  shareCourse(course: SharedCourse): Promise<string>;
  getSharedCourse(code: string): Promise<SharedCourse | null>;
  /** null removes your public profile (stops sharing). */
  savePublicProfile(uid: string, profile: PublicProfile | null): Promise<void>;
  getPublicProfiles(uids: string[]): Promise<PublicProfile[]>;

  /** How the signed-in user proves it's them again before deleting the account. */
  reauthKind(): "google" | "password" | "none";
  /**
   * Deletes everything: all your data, your public profile, courses you shared, and the login itself.
   * `password` is needed for email accounts (Firebase asks you to sign in again before deleting).
   */
  deleteAccount(uid: string, opts: { password?: string; sharedCodes: string[] }): Promise<void>;
}
