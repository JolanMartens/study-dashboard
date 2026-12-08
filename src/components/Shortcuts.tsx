"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Keyboard } from "lucide-react";
import { useData } from "@/lib/data";
import { THEMES } from "@/lib/themes";
import { TOGGLE_DONE_EVENT } from "./tasks/TasksTable";
import { Modal } from "./ui";
import { FOCUS_MODE_EVENT, TOGGLE_TIMER_EVENT } from "./focus/TimerProvider";
import { SHOW_SHORTCUTS_EVENT } from "./CommandPalette";

const LIST: { keys: string[]; what: string }[] = [
  { keys: ["N"], what: "New task" },
  { keys: ["Ctrl", "K"], what: "Command palette: search and run anything" },
  { keys: ["F"], what: "Start or pause the focus timer" },
  { keys: ["Z"], what: "Focus mode" },
  { keys: ["H"], what: "Show or hide done tasks" },
  { keys: ["["], what: "Previous semester" },
  { keys: ["]"], what: "Next semester" },
  { keys: ["D"], what: "Switch between light and dark" },
  { keys: ["1"], what: "Go to Dashboard" },
  { keys: ["2"], what: "Go to Courses" },
  { keys: ["3"], what: "Go to Timetable" },
  { keys: ["4"], what: "Go to Exams" },
  { keys: ["5"], what: "Go to Stats" },
  { keys: ["6"], what: "Go to Social" },
  { keys: ["7"], what: "Go to Settings" },
  { keys: ["?"], what: "Show this list" },
  { keys: ["Esc"], what: "Close a window or menu" },
];

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Global keyboard shortcuts, plus a small button in the corner that lists them. */
export function Shortcuts() {
  const router = useRouter();
  const path = usePathname();
  const { terms, activeTerm, setActiveTerm, profile, setProfile } = useData();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
      if (document.querySelector("[data-modal-open]") && e.key !== "?") return;
      const k = e.key;
      const go = (href: string) => path !== href && router.push(href);
      if (k === "?") return setOpen((o) => !o);
      if (k === "n" || k === "N") {
        e.preventDefault();
        if (path !== "/") {
          router.push("/");
          setTimeout(() => document.getElementById("new-task-input")?.focus(), 400);
        } else document.getElementById("new-task-input")?.focus();
        return;
      }
      if (k === "f" || k === "F") return void window.dispatchEvent(new Event(TOGGLE_TIMER_EVENT));
      if (k === "z" || k === "Z") return void window.dispatchEvent(new Event(FOCUS_MODE_EVENT));
      if (k === "h" || k === "H") return void window.dispatchEvent(new Event(TOGGLE_DONE_EVENT));
      if (k === "d" || k === "D") {
        const mode = THEMES.find((t) => t.id === profile?.theme)?.mode ?? "light";
        return setProfile({ theme: mode === "dark" ? "light" : "dark" });
      }
      if (k === "[" || k === "]") {
        const i = terms.findIndex((t) => t.id === activeTerm?.id);
        const next = terms[i + (k === "]" ? 1 : -1)];
        if (next) setActiveTerm(next.id);
        return;
      }
      if (k === "1") return void go("/");
      if (k === "2") return void go("/courses");
      if (k === "3") return void go("/timetable");
      if (k === "4") return void go("/exams");
      if (k === "5") return void go("/stats");
      if (k === "6") return void go("/social");
      if (k === "7") return void go("/settings");
    };
    const onShow = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(SHOW_SHORTCUTS_EVENT, onShow);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(SHOW_SHORTCUTS_EVENT, onShow);
    };
  }, [router, path, terms, activeTerm, setActiveTerm, profile, setProfile]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Keyboard shortcuts (?)"
        className="fixed bottom-4 right-4 z-30 print:hidden flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-md hover:text-text"
      >
        <Keyboard size={16} />
      </button>
      {open && (
        <Modal title="Keyboard shortcuts" onClose={() => setOpen(false)} width={420}>
          <div className="flex flex-col">
            {LIST.map((s) => (
              <div
                key={s.what}
                className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0"
              >
                <span>{s.what}</span>
                <span className="flex gap-1">
                  {s.keys.map((k) => (
                    <kbd
                      key={k}
                      className="min-w-[26px] rounded-md border border-line bg-hover px-1.5 py-0.5 text-center font-mono text-xs"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            Shortcuts don&apos;t fire while you&apos;re typing in a field. On a Mac, use ⌘ instead of Ctrl.
          </p>
        </Modal>
      )}
    </>
  );
}
