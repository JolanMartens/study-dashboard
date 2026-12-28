"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Modal } from "./ui";
import { t } from "@/lib/i18n";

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
      /** One big button, for things that touch other people too. */
      big: boolean;
      resolve: (v: boolean) => void;
    }
  | {
      kind: "text";
      title: string;
      body?: string;
      ok: string;
      initial: string;
      /** When set, OK only works once exactly this is typed (pasting is blocked). */
      expect?: string;
      danger?: boolean;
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
  opts: { body?: string; ok?: string; danger?: boolean; big?: boolean } = {},
): Promise<boolean> {
  return new Promise((resolve) =>
    open({
      kind: "confirm",
      title,
      body: opts.body,
      ok: opts.ok ?? "OK",
      danger: !!opts.danger,
      big: !!opts.big,
      resolve,
    }),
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

/**
 * Type a name to confirm (for things that are painful to lose). Pasting is blocked so it can't
 * happen by accident. Resolves true only when the exact text was typed.
 */
export function askTyped(title: string, expect: string, opts: { body?: string; ok?: string } = {}): Promise<boolean> {
  return new Promise((resolve) =>
    open({
      kind: "text",
      title,
      body: opts.body,
      ok: opts.ok ?? t("Delete"),
      initial: "",
      expect,
      danger: true,
      resolve: (v) => resolve(v === expect),
    }),
  );
}

/** "Delete X? This can't be undone." with a red Delete button. */
export function confirmDelete(what: string, extra?: string) {
  return askConfirm(t("Delete {what}?", { what: what }), {
    body: [extra, t("This can't be undone.")].filter(Boolean).join(" "),
    ok: t("Delete"),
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
  const cancelRef = useRef<HTMLButtonElement>(null);
  const big = req.kind === "confirm" && req.big;
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (req.kind === "text") inputRef.current?.select();
    // With the big button, a stray Enter or Space cancels.
    else (big ? cancelRef : okRef).current?.focus();
  }, [req.kind, big]);

  const expect = req.kind === "text" ? req.expect : undefined;
  const blocked = expect !== undefined && text !== expect;
  const submit = () => {
    if (blocked) return;
    finish(req.kind === "text" ? (expect !== undefined ? text : text.trim() || null) : true);
  };
  const danger = req.danger;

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
          {...(expect !== undefined && {
            placeholder: expect,
            autoComplete: "off",
            spellCheck: false,
            onPaste: (e: React.ClipboardEvent) => e.preventDefault(),
            onDrop: (e: React.DragEvent) => e.preventDefault(),
          })}
        />
      )}
      <div className={big ? "flex flex-col-reverse gap-2" : "flex justify-end gap-2"}>
        <button ref={cancelRef} className={`btn ${big ? "justify-center py-2" : ""}`} onClick={() => finish(null)}>
          {t("Cancel")}
        </button>
        <button
          ref={okRef}
          className={`btn ${danger ? "border-danger bg-danger text-white" : "btn-primary"} ${
            big ? "justify-center py-3 text-base font-semibold" : ""
          }`}
          onClick={submit}
          disabled={blocked}
        >
          {req.ok}
        </button>
      </div>
    </Modal>
  );
}
