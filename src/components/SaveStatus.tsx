"use client";

import { useEffect, useState } from "react";
import { CloudCheck, CloudExclamationPoint, CloudOff, CloudUpload } from "lucide-react";
import { useData } from "@/lib/data";

/**
 * A small cloud in the top bar that says where your changes are. Saves are bundled a moment after you
 * stop, so this is how you know a change made it (and that it's safe to close the tab).
 */
export function SaveStatus() {
  const { saveStatus } = useData();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const busy = saveStatus === "pending" || saveStatus === "saving";
  const [Icon, label, tone] = !online
    ? [
        CloudOff,
        busy ? "Offline: your changes are kept and sent when you're back online" : "Offline",
        "text-[var(--st-todo-fg)]",
      ]
    : saveStatus === "error"
      ? [CloudExclamationPoint, "A change could not be saved (see the message above)", "text-[var(--st-todo-fg)]"]
      : busy
        ? [CloudUpload, "Saving…", "text-muted"]
        : [CloudCheck, "All changes saved", "text-muted opacity-60"];

  return (
    <span
      className={`hidden h-[30px] w-[30px] shrink-0 items-center justify-center sm:flex ${tone}`}
      title={label}
      aria-label={label}
      role="status"
    >
      <Icon size={15} className={busy && online ? "animate-pulse" : ""} />
    </span>
  );
}
