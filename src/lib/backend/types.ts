import type { Profile } from "../types";

export type TableName = "contexts" | "years" | "terms" | "courses" | "chapters" | "tasks" | "widgets";
export const TABLES: TableName[] = ["contexts", "years", "terms", "courses", "chapters", "tasks", "widgets"];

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
}
