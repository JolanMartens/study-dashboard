import { useSyncExternalStore } from "react";

/*
 * One small message at the bottom of the screen, like "Task deleted · Undo".
 * Call showToast from anywhere; <ToastHost /> (mounted once in the app shell) shows it.
 */

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  /** How long it stays (ms). */
  ms: number;
}

let current: Toast | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(text: string, opts: { action?: Toast["action"]; ms?: number } = {}) {
  if (timer) clearTimeout(timer);
  current = { id: ++seq, text, action: opts.action, ms: opts.ms ?? 6000 };
  timer = setTimeout(hideToast, current.ms);
  emit();
  return current.id;
}

export function hideToast(id?: number) {
  if (id !== undefined && current?.id !== id) return;
  if (timer) clearTimeout(timer);
  timer = null;
  current = null;
  emit();
}

/** Runs the action of the toast on screen (Ctrl+Z for "Undo"). Returns false if there is none. */
export function runToastAction() {
  const t = current;
  if (!t?.action) return false;
  hideToast();
  t.action.run();
  return true;
}

export function useToast() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
