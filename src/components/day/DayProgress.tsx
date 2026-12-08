"use client";

import { useEffect, useRef, useState } from "react";
import type { TagColor } from "@/lib/types";
import { tagFg } from "@/lib/constants";
import { Bunny } from "./Bunny";

export type ProgressStyle = "simple" | "segments" | "liquid" | "stack" | "bunny";
export const PROGRESS_STYLES: { id: ProgressStyle; label: string }[] = [
  { id: "simple", label: "Simple bar" },
  { id: "segments", label: "Segments" },
  { id: "liquid", label: "Liquid" },
  { id: "stack", label: "Course colors" },
  { id: "bunny", label: "Bunny" },
];

export interface ProgressItem {
  id: string;
  done: boolean;
  /** Course color, for the course color style. */
  color?: TagColor | null;
  label?: string;
}

/** True for a moment after `value` goes up (to play a small "pull" or "pop"). */
function useBump(value: number, ms = 900) {
  const [bump, setBump] = useState(false);
  const prev = useRef(value);
  useEffect(() => {
    const up = value > prev.current;
    prev.current = value;
    if (!up) return;
    const on = setTimeout(() => setBump(true), 0);
    const off = setTimeout(() => setBump(false), ms);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [value, ms]);
  return bump;
}

/** Today's progress in one of a few styles. Kept low so it doesn't take over the page. */
export function DayProgress({ items, style }: { items: ProgressItem[]; style: ProgressStyle }) {
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  const p = total ? done / total : 0;
  const all = total > 0 && done === total;

  return (
    <div
      className="flex items-center gap-3"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <div className="min-w-0 flex-1">
        {style === "simple" && <SimpleBar p={p} />}
        {style === "segments" && <Segments items={items} all={all} />}
        {style === "liquid" && <Liquid p={p} />}
        {style === "stack" && <Stack items={items} />}
        {style === "bunny" && <BunnyBar p={p} total={total} done={done} />}
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {done}
        <span className="font-normal text-muted">/{total}</span>
      </span>
    </div>
  );
}

function SimpleBar({ p }: { p: number }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-hover">
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
        style={{ width: `${p * 100}%` }}
      />
    </div>
  );
}

function Segments({ items, all }: { items: ProgressItem[]; all: boolean }) {
  if (!items.length) return <div className="h-2.5 rounded-full bg-hover" />;
  // Done ones first, so the bar fills from the left whatever order you tick things off in.
  const sorted = [...items].sort((a, b) => Number(b.done) - Number(a.done));
  return (
    <div className={`relative flex h-2.5 gap-[3px] ${all ? "dp-shine" : ""}`}>
      {sorted.map((it) => (
        <div
          key={it.id}
          title={it.label}
          className={`h-full flex-1 rounded-full transition-colors duration-300 ${it.done ? "dp-pop bg-accent" : "bg-hover"}`}
        />
      ))}
    </div>
  );
}

function Liquid({ p }: { p: number }) {
  // Starts as cool water and turns into your theme color as the day fills up.
  const color = `color-mix(in srgb, var(--accent) ${Math.round(35 + p * 65)}%, #6fc3e8)`;
  return (
    <div className="relative h-4 overflow-hidden rounded-full bg-hover">
      <div
        className="dp-liquid absolute inset-y-0 left-0 rounded-full transition-[width] duration-1000 ease-out"
        style={{ width: `${p * 100}%`, background: color }}
      >
        <div className="dp-wave absolute inset-x-0 top-0 h-full" />
        <div className="dp-bubbles absolute inset-0" />
      </div>
    </div>
  );
}

function Stack({ items }: { items: ProgressItem[] }) {
  const total = items.length;
  const done = items.filter((i) => i.done);
  return (
    <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-hover">
      {done.map((it) => (
        <div
          key={it.id}
          title={it.label}
          className="dp-grow h-full first:rounded-l-full"
          style={{ width: `${100 / total}%`, background: it.color ? tagFg(it.color) : "var(--accent)" }}
        />
      ))}
    </div>
  );
}

function BunnyBar({ p, total, done }: { p: number; total: number; done: number }) {
  const pulling = useBump(done, 1100);
  const free = total === 0 || done === total;
  if (free) {
    // Nothing (left) to do: a little field to hop around in.
    return (
      <div className="relative h-7">
        <div className="dp-grass absolute inset-x-0 bottom-0 h-2.5 rounded-full" />
        <div className="dp-roam absolute bottom-1.5 left-0">
          <Bunny state="hop" />
        </div>
      </div>
    );
  }
  return (
    <div className="relative h-7">
      <div className="absolute inset-x-0 bottom-0 h-2.5 overflow-hidden rounded-full bg-hover">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-out"
          style={{ width: `${p * 100}%` }}
        />
      </div>
      {/* The bunny walks just ahead of the bar with a rope to its end. */}
      <div
        className="absolute bottom-1.5 transition-[left] duration-1000 ease-out"
        style={{ left: `calc(${Math.min(p, 0.94) * 100}% - 2px)` }}
      >
        <svg width="14" height="12" className="absolute -left-1 bottom-0 overflow-visible" aria-hidden>
          <path
            d={pulling ? "M0 11 L13 5" : "M0 11 Q7 12 13 6"}
            stroke="var(--muted)"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        <div className="ml-2.5">
          <Bunny state={pulling ? "pull" : "idle"} />
        </div>
      </div>
    </div>
  );
}
