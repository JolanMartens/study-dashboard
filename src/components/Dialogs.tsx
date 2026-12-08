"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Modal } from "./ui";

/**
 * The app's own confirm and prompt dialogs, used instead of the browser's popups.
 * Call askConfirm / askText from anywhere; <DialogHost /> (mounted once in the app shell) shows them.
 */

type Request =
  | {
      kind: "confirm";
      title: string;
      body?: string;
      ok: string;
      danger: boolean;
      resolve: (v: boolean) => void;
    }
  | {
      kind: "text";
      title: string;
      body?: string;
      ok: string;
      initial: string;
      resolve: (v: string | null) => void;
    };

let current: Request | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function open(r: Request) {
  // Only one dialog at a time: a new one cancels the old.
  if (current) finish(null);
  current = r;
  emit();
}
function finish(value: boolean | string | null) {
  const r = current;
  current = null;
  emit();
  if (!r) return;
  if (r.kind === "confirm") r.resolve(value === true);
  else r.resolve(typeof value === "string" ? value : null);
}

export function askConfirm(
  title: string,
  opts: { body?: string; ok?: string; danger?: boolean } = {},
): Promise<boolean> {
  return new Promise((resolve) =>
    open({ kind: "confirm", title, body: opts.body, ok: opts.ok ?? "OK", danger: !!opts.danger, resolve }),
  );
}

export function askText(
  title: string,
  opts: { body?: string; ok?: string; initial?: string } = {},
): Promise<string | null> {
  return new Promise((resolve) =>
    open({ kind: "text", title, body: opts.body, ok: opts.ok ?? "OK", initial: opts.initial ?? "", resolve }),
  );
}

/** "Delete X? This can't be undone." with a red Delete button. */
export function confirmDelete(what: string, extra?: string) {
  return askConfirm(`Delete ${what}?`, {
    body: [extra, "This can't be undone."].filter(Boolean).join(" "),
    ok: "Delete",
    danger: true,
  });
}

export function DialogHost() {
  const req = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  if (!req) return null;
  return (
    <div className="relative z-[60]">
      <DialogView key={req.title + req.kind} req={req} />
    </div>
  );
}

function DialogView({ req }: { req: Request }) {
  const [text, setText] = useState(req.kind === "text" ? req.initial : "");
  const okRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (req.kind === "text") inputRef.current?.select();
    else okRef.current?.focus();
  }, [req.kind]);

  const submit = () => finish(req.kind === "text" ? text.trim() || null : true);

  return (
    <Modal title={req.title} onClose={() => finish(null)} width={400}>
      {req.body && <p className="mb-4 text-sm text-muted">{req.body}</p>}
      {req.kind === "text" && (
        <input
          ref={inputRef}
          className="input mb-4"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
      )}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={() => finish(null)}>
          Cancel
        </button>
        <button
          ref={okRef}
          className={`btn ${req.kind === "confirm" && req.danger ? "border-danger bg-danger text-white" : "btn-primary"}`}
          onClick={submit}
        >
          {req.ok}
        </button>
      </div>
    </Modal>
  );
}
