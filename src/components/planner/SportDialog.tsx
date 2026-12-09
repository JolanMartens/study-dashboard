"use client";

import { useState } from "react";
import { Clock, X } from "lucide-react";
import { useData } from "@/lib/data";
import { formatEst } from "@/lib/stats";
import type { PlanBlock } from "@/lib/types";
import { Modal } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";

/**
 * Sport and exercise in the week planner. These blocks sit in your day like anything else,
 * but never count toward your study stats.
 */

export const SPORT_EMOJI = [
  "🏃",
  "🚴",
  "🏊",
  "🏋️",
  "⚽",
  "🏀",
  "🎾",
  "🧘",
  "🥊",
  "🧗",
  "⛷️",
  "🚶",
  "🤸",
  "🏐",
  "🏓",
  "💃",
];
export const SPORT_COLOR = "green" as const;
export const DEFAULT_SPORT_ICON = "🏃";

const EST_CHOICES = [15, 30, 45, 60, 90, 120];

/** Quick choices for how long something takes, plus your own number of minutes. */
export function EstPicker({
  value,
  onChange,
  compact = false,
}: {
  value: number | null | undefined;
  onChange: (m: number | null) => void;
  compact?: boolean;
}) {
  const custom = value != null && !EST_CHOICES.includes(value);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {EST_CHOICES.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(value === m ? null : m)}
          aria-pressed={value === m}
          className={`rounded-md border px-1.5 ${compact ? "py-0 text-[11px]" : "py-0.5 text-xs"} tabular-nums ${
            value === m ? "border-accent bg-hover font-semibold" : "border-line text-muted hover:text-text"
          }`}
        >
          {formatEst(m)}
        </button>
      ))}
      <label
        className={`flex items-center gap-1 rounded-md border px-1 ${compact ? "text-[11px]" : "text-xs"} ${
          custom ? "border-accent bg-hover" : "border-line text-muted"
        }`}
        title="Your own number of minutes"
      >
        <input
          type="number"
          min={1}
          max={720}
          placeholder="min"
          className="w-10 bg-transparent py-0.5 text-center tabular-nums outline-none"
          value={custom ? value! : ""}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value));
            onChange(n > 0 ? Math.min(720, n) : null);
          }}
        />
      </label>
      {value != null && (
        <button
          type="button"
          className="icon-btn h-5 w-5"
          onClick={() => onChange(null)}
          title="No estimate"
          aria-label="Clear the estimate"
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}

/** The little "⏱ 45m" label for a block with an estimate. */
export function EstBadge({ minutes, className = "" }: { minutes: number; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 tabular-nums ${className}`} title="Estimated time">
      <Clock size={11} className="shrink-0" />
      {formatEst(minutes)}
    </span>
  );
}

/** Add a sport block on a day (or edit one): a title, what you'll do, an icon and how long. */
export function SportDialog({
  date,
  slot,
  block,
  onClose,
}: {
  date: string;
  slot: number;
  /** Set to edit an existing sport block. */
  block?: PlanBlock;
  onClose: () => void;
}) {
  const { insert, update } = useData();
  const [title, setTitle] = useState(block?.text ?? "");
  const [note, setNote] = useState(block?.note ?? "");
  const [icon, setIcon] = useState(block?.icon ?? DEFAULT_SPORT_ICON);
  const [est, setEst] = useState<number | null>(block?.est ?? 60);
  const day = new Date(date + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  const save = () => {
    const text = title.trim() || "Sport";
    if (block) update("blocks", block.id, { text, note: note.trim(), icon, est });
    else
      insert("blocks", {
        date,
        slot,
        done: false,
        plan: "week",
        kind: "sport",
        course_id: null,
        chapter_id: null,
        text,
        note: note.trim(),
        icon,
        est,
      });
    onClose();
  };

  return (
    <Modal title={block ? "Edit sport" : "Add sport or exercise"} onClose={onClose} width={440}>
      <p className="-mt-2 mb-4 text-sm text-muted">
        {day}. Sport shows up in your day but never counts toward your study stats.
      </p>
      <div className="mb-3 flex items-center gap-2">
        <IconPicker value={icon} onChange={setIcon} />
        <input
          autoFocus
          className="input"
          placeholder="Title, e.g. Running, Gym, Football practice"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {SPORT_EMOJI.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => setIcon(e)}
            className={`flex h-8 w-8 items-center justify-center rounded-md border text-lg ${
              icon === e ? "border-accent bg-hover" : "border-transparent hover:bg-hover"
            }`}
            aria-label={`Icon ${e}`}
          >
            {e}
          </button>
        ))}
      </div>
      <textarea
        className="input mb-3 min-h-20 resize-y"
        placeholder="What will you do? e.g. 5 km easy pace, legs day, 30 min stretching"
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="mb-5">
        <div className="mb-1 text-sm font-medium">How long?</div>
        <EstPicker value={est} onChange={setEst} />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save}>
          {block ? "Save" : "Add to planner"}
        </button>
      </div>
    </Modal>
  );
}
