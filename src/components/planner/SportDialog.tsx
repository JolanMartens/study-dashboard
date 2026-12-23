"use client";

import { useState } from "react";
import { Clock, X } from "lucide-react";
import { useData } from "@/lib/data";
import { formatEst } from "@/lib/stats";
import type { PlanBlock, TagColor } from "@/lib/types";
import { Modal } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";
import { Icon } from "@/components/Icon";
import { parseIcon } from "@/lib/icons";
import { dateLocale, t } from "@/lib/i18n";

/**
 * Sport and exercise in the week planner. These blocks sit in your day like anything else,
 * but never count toward your study stats.
 */

/** Ready-made sports: an icon with a color that suits it (you can still pick any icon, emoji or picture). */
export const SPORT_PRESETS: { icon: string; label: string; title: string }[] = [
  { icon: "tabler:run:orange", label: t("Running"), title: t("Running") },
  { icon: "tabler:bike:green", label: t("Cycling"), title: t("Cycling") },
  { icon: "tabler:swimming:blue", label: t("Swimming"), title: t("Swimming") },
  { icon: "tabler:barbell:red", label: t("Gym"), title: t("Gym") },
  { icon: "tabler:ball-football:green", label: t("Football"), title: t("Football") },
  { icon: "tabler:ball-basketball:orange", label: t("Basketball"), title: t("Basketball") },
  { icon: "tabler:ball-tennis:yellow", label: t("Tennis"), title: t("Tennis") },
  { icon: "tabler:ball-volleyball:yellow", label: t("Volleyball"), title: t("Volleyball") },
  { icon: "tabler:yoga:purple", label: t("Yoga"), title: t("Yoga") },
  { icon: "tabler:stretching:pink", label: t("Stretching"), title: t("Stretching") },
  { icon: "tabler:karate:red", label: t("Martial arts"), title: t("Martial arts") },
  { icon: "tabler:trekking:brown", label: t("Hiking"), title: t("Hiking") },
  { icon: "tabler:walk:brown", label: t("Walk"), title: t("Walk") },
  { icon: "tabler:kayak:blue", label: t("Rowing"), title: t("Rowing") },
  { icon: "tabler:ping-pong:red", label: t("Table tennis"), title: t("Table tennis") },
  { icon: "tabler:skateboarding:gray", label: t("Skating"), title: t("Skating") },
];
export const DEFAULT_SPORT_ICON = "tabler:run:orange";
/** Sport blocks take the color of their icon (green for emoji and pictures). */
export function sportColor(icon?: string | null): TagColor {
  const p = parseIcon(icon || DEFAULT_SPORT_ICON);
  if ((p.kind === "tabler" || p.kind === "lucide") && p.color && p.color !== "default") return p.color as TagColor;
  return "green";
}
/** The color of the quick "Add sport" buttons. */
export const SPORT_COLOR = "green" as const;

const EST_CHOICES = [30, 60, 90, 120];

/**
 * How long something takes: four quick choices (30m, 1h, 1h 30m, 2h), or type your own hours and minutes
 * (1 h and 10 min is 70 minutes; leave one empty for just minutes or just hours).
 */
export function EstPicker({
  value,
  onChange,
  compact = false,
  choices = EST_CHOICES,
  clearLabel,
}: {
  value: number | null | undefined;
  onChange: (m: number | null) => void;
  compact?: boolean;
  /** The quick choices, in minutes (four fit a row). */
  choices?: number[];
  /** Names the clear button when this isn't about an estimate. */
  clearLabel?: string;
}) {
  const custom = value != null && !choices.includes(value);
  const [h, setH] = useState(custom ? String(Math.floor(value! / 60) || "") : "");
  const [m, setM] = useState(custom ? String(value! % 60 || "") : "");
  const setCustom = (hh: string, mm: string) => {
    setH(hh);
    setM(mm);
    const total = (Math.max(0, Number(hh) || 0) * 60 + Math.max(0, Number(mm) || 0)) | 0;
    onChange(total > 0 ? Math.min(24 * 60, total) : null);
  };
  const size = compact ? "text-xs" : "text-sm";
  const field = (on: boolean) =>
    `flex flex-1 items-center gap-1 rounded-md border px-2 ${on ? "border-accent bg-hover text-text" : "border-line"}`;
  return (
    <div className={`flex flex-col gap-1.5 ${size}`}>
      <div className="grid grid-cols-4 gap-1">
        {choices.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setH("");
              setM("");
              onChange(value === c ? null : c);
            }}
            aria-pressed={value === c}
            className={`rounded-md border py-1 tabular-nums ${
              value === c
                ? "border-accent bg-hover font-semibold"
                : "border-line text-muted hover:bg-hover hover:text-text"
            }`}
          >
            {formatEst(c)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1 text-muted">
        <label className={field(custom)}>
          <input
            type="number"
            min={0}
            max={24}
            placeholder="0"
            className="w-full min-w-0 bg-transparent py-1 text-center tabular-nums outline-none"
            value={h}
            onChange={(e) => setCustom(e.target.value, m)}
            aria-label={t("Hours")}
          />
          {t("h")}
        </label>
        <label className={field(custom)}>
          <input
            type="number"
            min={0}
            max={59}
            placeholder="0"
            className="w-full min-w-0 bg-transparent py-1 text-center tabular-nums outline-none"
            value={m}
            onChange={(e) => setCustom(h, e.target.value)}
            aria-label={t("Minutes")}
          />
          {t("min")}
        </label>
        <button
          type="button"
          className={`icon-btn h-7 w-7 ${value == null ? "invisible" : ""}`}
          onClick={() => setCustom("", "")}
          title={clearLabel ?? t("No estimate")}
          aria-label={clearLabel ?? t("Clear the estimate")}
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

/** Plan settings: whether estimated time shows up in the planners (default on). */
export function useShowEst() {
  const { profile } = useData();
  return profile?.plan_est !== false;
}

/** The little "⏱ 45m" label for a block with an estimate. */
export function EstBadge({ minutes, className = "" }: { minutes: number; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 tabular-nums ${className}`} title={t("Estimated time")}>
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
  const showEst = useShowEst();
  const [title, setTitle] = useState(block?.text ?? "");
  const [note, setNote] = useState(block?.note ?? "");
  const [icon, setIcon] = useState(block?.icon ?? DEFAULT_SPORT_ICON);
  const [est, setEst] = useState<number | null>(block?.est ?? (showEst ? 60 : null));
  const day = new Date(date + "T12:00").toLocaleDateString(dateLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const save = () => {
    const text = title.trim() || t("Sport");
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
    <Modal title={block ? t("Edit sport") : t("Add sport or exercise")} onClose={onClose} width={440}>
      <p className="-mt-2 mb-4 text-sm text-muted">
        {t("{day}. Sport shows up in your day but never counts toward your study stats.", { day: day })}
      </p>
      <div className="mb-3 flex items-center gap-2">
        <IconPicker value={icon} onChange={setIcon} />
        <input
          autoFocus
          className="input"
          placeholder={t("Title, e.g. Running, Gym, Football practice")}
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {SPORT_PRESETS.map((sp) => (
          <button
            key={sp.icon}
            type="button"
            onClick={() => {
              setIcon(sp.icon);
              if (!title.trim() || SPORT_PRESETS.some((x) => x.title === title)) setTitle(sp.title);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-md border ${
              icon === sp.icon ? "border-accent bg-hover" : "border-transparent hover:bg-hover"
            }`}
            title={sp.label}
            aria-label={sp.label}
          >
            <Icon value={sp.icon} size={20} />
          </button>
        ))}
      </div>
      <textarea
        className="input mb-3 min-h-20 resize-y"
        placeholder={t("What will you do? e.g. 5 km easy pace, legs day, 30 min stretching")}
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
      />
      {showEst ? (
        <div className="mb-5">
          <div className="mb-1 text-sm font-medium">{t("Estimated time")}</div>
          <EstPicker value={est} onChange={setEst} />
        </div>
      ) : (
        <div className="mb-5" />
      )}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button className="btn btn-primary" onClick={save}>
          {block ? t("Save") : t("Add to planner")}
        </button>
      </div>
    </Modal>
  );
}
