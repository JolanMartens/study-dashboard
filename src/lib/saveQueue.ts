import type { Row, TableName, WriteOp } from "./backend/types";

/*
 * Saving in bundles. The screen changes right away, but the database only gets the end result a moment
 * after you stop (typing, dragging, clicking through statuses...). Ten edits to the same row become one write.
 * Firestore's free plan counts every document write, so this keeps a few busy users far under the daily limit.
 */

/** Wait this long after the last change before saving. */
export const SAVE_DELAY_MS = 1500;
/** But never longer than this after the first unsaved change (someone who keeps typing still gets saved). */
export const SAVE_MAX_WAIT_MS = 6000;

export const opKey = (table: TableName, id: string) => `${table}/${id}`;
export const opId = (op: WriteOp) => (op.kind === "set" ? op.row.id : op.id);

/** Folds a new write into the one already waiting for the same row, so only the end result gets saved. */
export function mergeOp(prev: WriteOp | undefined, next: WriteOp): WriteOp {
  if (!prev) return next;
  if (next.kind === "set" || next.kind === "delete") return next;
  // next is an update
  if (prev.kind === "delete") return prev; // the row is gone; updating it would fail
  if (prev.kind === "set") return { kind: "set", table: prev.table, row: { ...prev.row, ...next.patch } as Row };
  return { kind: "update", table: prev.table, id: prev.id, patch: { ...prev.patch, ...next.patch } };
}

/**
 * New sort values for a reordered list that touch as few rows as possible. Moving one item usually changes
 * one row (it gets a value between its new neighbours) instead of renumbering the whole list.
 * Returns only the rows whose sort changes.
 */
export function minimalSorts(current: Map<string, number>, orderedIds: string[]): Map<string, number> {
  const n = orderedIds.length;
  const vals = orderedIds.map((id) => current.get(id));
  // Longest strictly increasing run of the existing values: those rows can keep theirs.
  const keep = new Array<boolean>(n).fill(false);
  const tails: number[] = []; // index into orderedIds of the smallest tail for each length
  const prevIdx = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const v = vals[i];
    if (v === undefined || !Number.isFinite(v)) continue;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((vals[tails[mid]] as number) < v) lo = mid + 1;
      else hi = mid;
    }
    prevIdx[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
  }
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prevIdx[i]) keep[i] = true;

  const out = new Map<string, number>();
  let i = 0;
  let ok = true;
  while (i < n) {
    if (keep[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !keep[j]) j++;
    const lo = i > 0 ? (vals[i - 1] as number) : null; // i-1 is kept (or i is 0)
    const hi = j < n ? (vals[j] as number) : null;
    const k = j - i;
    for (let x = 0; x < k; x++) {
      let v: number;
      if (lo === null && hi === null) v = x + 1;
      else if (lo === null) v = (hi as number) - (k - x);
      else if (hi === null) v = lo + x + 1;
      else v = lo + ((hi - lo) * (x + 1)) / (k + 1);
      out.set(orderedIds[i + x], v);
    }
    i = j;
  }
  // Check the result really is in order with room to spare; otherwise renumber 1..n like before.
  let last = -Infinity;
  for (const id of orderedIds) {
    const v = out.get(id) ?? current.get(id);
    if (v === undefined || !(v > last) || (last !== -Infinity && v - last < 1e-6)) ok = false;
    if (v !== undefined) last = v;
  }
  if (!ok) {
    const full = new Map<string, number>();
    orderedIds.forEach((id, idx) => {
      if (current.get(id) !== idx + 1) full.set(id, idx + 1);
    });
    return full;
  }
  return out;
}
