"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { hideToast, runToastAction, useToast } from "@/lib/toast";
import { t } from "@/lib/i18n";

/** Shows the message from showToast at the bottom of the screen. Ctrl+Z (⌘Z) runs its Undo. */
export function ToastHost() {
  const toast = useToast();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      // Leave Ctrl+Z alone while typing: it undoes the text there.
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (runToastAction()) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!toast) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+var(--nowbar,0px)+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-6 print:hidden"
      role="status"
      aria-live="polite"
    >
      <div
        key={toast.id}
        className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-[var(--text)] py-2 pl-4 pr-2 text-sm text-[var(--bg)] shadow-xl"
      >
        <span className="min-w-0 truncate">{toast.text}</span>
        {toast.action && (
          <button
            className="shrink-0 rounded-md px-2 py-1 font-semibold underline-offset-2 hover:underline"
            onClick={runToastAction}
            title={t("Ctrl Z")}
          >
            {toast.action.label}
          </button>
        )}
        <button
          className="shrink-0 rounded-md p-1 opacity-70 hover:opacity-100"
          onClick={() => hideToast()}
          aria-label={t("Close")}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
