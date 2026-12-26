"use client";

/** What you're working on under a timer: the same in a study room (Room.tsx) and with your own (TimerProvider.tsx). */
import { useData } from "@/lib/data";
import type { ChapterStatus, LessonStatus, SessionLink } from "@/lib/types";

/** A task, planned block, chapter or lesson you work on. */
export type RoomTask = SessionLink & {
  kind: "task" | "block" | "chapter" | "lesson";
  /** Continued after it was completed: completing it again doesn't move its status again. */
  again?: boolean;
  /** With again: its status before the first Complete, so Undo still puts that back. */
  againPrev?: string | null;
  againChanged?: boolean;
};

/** One thing you completed, for the timeline. */
export interface RoomDone {
  label: string;
  courseId: string | null;
  minutes: number;
  /** When you pressed Complete (ms). */
  at: number;
  /** What it was, and its status before (for Undo). */
  task?: RoomTask;
  prev?: string | null;
  changed?: boolean;
}

export interface TaskFlow {
  /** What you are working on (only you see it). The timer's time counts for it. */
  task: RoomTask | null;
  /** Switch to something else: the time so far is saved for what you were on. The timer keeps going. */
  setTask: (task: RoomTask | null) => void;
  /** Done with it: saves the time it took, ticks it off, and you pick the next one. */
  completeTask: () => void;
  /** What you finished, newest first (per room, on all your devices; or today's in this browser, with your own timer). */
  done: RoomDone[];
  /** Seconds you've spent on what you're working on now (breaks not counted). */
  taskSeconds: number;
  /** Pressed Complete by accident: back to how it was, and back to working on it. */
  undoDone: (at: number) => void;
  /** Work on a finished item some more: it stays done, and its time keeps adding up from where it was. */
  continueDone: (at: number) => void;
  /** On your own break: your time isn't counted until you're back. */
  away: boolean;
  /** How long you've been on your break (seconds), for the break clock. */
  awaySeconds: number;
  setAway: (away: boolean) => void;
}

export function readDone(key: string | null): RoomDone[] {
  if (!key || typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

const NEXT_CHAPTER: Record<ChapterStatus, ChapterStatus> = {
  todo: "ready",
  active: "ready",
  ready: "mastered",
  mastered: "mastered",
};

/** Ticks an item off, and puts it back. */
export function useItemStatus() {
  const { tasks, blocks, chapters, lessons, setTaskStatus, toggleBlockDone, update } = useData();
  /** Ticks it off and says what it was before, so `restore` can put that back. */
  const tickOff = (t: RoomTask): Pick<RoomDone, "prev" | "changed"> => {
    let prev: string | null = null;
    let changed = true;
    if (t.again) {
      prev = t.againPrev ?? null;
      changed = !!t.againChanged;
    } else if (t.kind === "task") {
      const row = tasks.find((x) => x.id === t.itemId);
      prev = row?.status ?? null;
      if (row && row.status !== "done") setTaskStatus(row, "done");
      else changed = false;
    } else if (t.kind === "block") {
      const b = blocks.find((x) => x.id === t.itemId);
      prev =
        lessons.find((x) => x.id === b?.lesson_id)?.status ??
        chapters.find((x) => x.id === b?.chapter_id)?.status ??
        null;
      if (b && !b.done) toggleBlockDone(b);
      else changed = false;
    } else if (t.kind === "chapter") {
      const c = chapters.find((x) => x.id === t.itemId);
      prev = c?.status ?? null;
      if (c) update("chapters", c.id, { status: NEXT_CHAPTER[c.status], status_at: new Date().toISOString() });
      else changed = false;
    } else if (t.kind === "lesson") {
      prev = lessons.find((x) => x.id === t.itemId)?.status ?? null;
      update("lessons", t.itemId, { status: "done", status_at: new Date().toISOString() });
    }
    return { prev: changed ? prev : null, changed };
  };
  /**
   * Puts its status back (the time you studied stays saved: you really did study it). It can be ticked off on another
   * device: this one doesn't show that until it's reloaded, so what it shows doesn't decide whether to put it back.
   */
  const restore = (d: RoomDone) => {
    const t = d.task;
    if (!t || !d.changed) return;
    if (t.kind === "task") {
      const row = tasks.find((x) => x.id === t.itemId);
      if (row) setTaskStatus(row, (d.prev as "todo" | "active") || "todo");
    } else if (t.kind === "block") {
      const b = blocks.find((x) => x.id === t.itemId);
      if (b?.done) toggleBlockDone(b);
      else if (b) {
        update("blocks", b.id, { done: false, prev_status: null });
        if (d.prev && b.lesson_id) update("lessons", b.lesson_id, { status: d.prev as LessonStatus });
        else if (d.prev && b.chapter_id) update("chapters", b.chapter_id, { status: d.prev as ChapterStatus });
      }
    } else if (t.kind === "chapter" && d.prev) {
      update("chapters", t.itemId, { status: d.prev as ChapterStatus });
    } else if (t.kind === "lesson" && d.prev) {
      update("lessons", t.itemId, { status: d.prev as LessonStatus });
    }
  };
  return { tickOff, restore };
}
