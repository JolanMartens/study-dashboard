import type { Row, TableName } from "./types";

/*
 * A copy of your data kept in this browser (IndexedDB), so opening the app only downloads what changed
 * since last time instead of every row again. Every row the app writes carries a server time (_u); deleted
 * rows are left behind as small "tombstones" (_del) for a while so other devices notice they're gone.
 */

/** Server time of the newest change seen in a table (Firestore Timestamp parts). */
export interface SyncMark {
  s: number;
  n: number;
}

export interface SyncSnapshot {
  v: 1;
  /** When this browser last downloaded everything (ms, this computer's clock). */
  fullAt: number;
  /** When the copy was last checked against the row counts in the database (see loadAll). */
  checkedAt?: number;
  marks: Partial<Record<TableName, SyncMark | null>>;
  tables: Record<TableName, Row[]>;
}

const DB = "study-dashboard-sync";
const STORE = "snapshots";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("No IndexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readSnapshot(uid: string): Promise<SyncSnapshot | null> {
  try {
    const snap = await run("readonly", (s) => s.get(uid) as IDBRequest<SyncSnapshot | undefined>);
    return snap && snap.v === 1 ? snap : null;
  } catch {
    return null;
  }
}

export async function writeSnapshot(uid: string, snap: SyncSnapshot): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(snap, uid));
  } catch {
    // No room or private browsing: next time just downloads everything.
  }
}

export async function clearSnapshot(uid?: string): Promise<void> {
  try {
    await run("readwrite", (s) => (uid ? s.delete(uid) : s.clear()));
  } catch {
    /* nothing to clear */
  }
}

export const laterMark = (a: SyncMark | null | undefined, b: SyncMark | null | undefined) =>
  !a ? (b ?? null) : !b ? a : a.s > b.s || (a.s === b.s && a.n >= b.n) ? a : b;
