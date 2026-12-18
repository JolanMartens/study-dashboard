"use client";

import { useEffect, useRef, useState } from "react";
import type { TagColor } from "@/lib/types";
import { tagFg } from "@/lib/constants";
import { Animal, Fish, type AnimalKind } from "./Bunny";
import { t } from "@/lib/i18n";

export type ProgressStyle = "simple" | "segments" | "liquid" | "stack" | "bunny";
export const PROGRESS_STYLES: { id: ProgressStyle; label: string }[] = [
  { id: "simple", label: t("Simple bar") },
  { id: "segments", label: t("Segments") },
  { id: "liquid", label: t("Liquid") },
  { id: "stack", label: t("Course colors") },
  { id: "bunny", label: t("Animal") },
];

export interface ProgressItem {
  id: string;
  done: boolean;
  /** Course color, for the course color style. */
  color?: TagColor | null;
  label?: string;
}

/** Today's progress in one of a few styles. Kept low so it doesn't take over the page. */
export function DayProgress({
  items,
  style,
  grass = "green",
  grassOn = true,
  animal = "bunny",
}: {
  items: ProgressItem[];
  style: ProgressStyle;
  /** "green", "theme" or a hex color: used for the animal's bar and its grass. */
  grass?: string;
  grassOn?: boolean;
  animal?: AnimalKind;
}) {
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
        {style === "bunny" && animal === "fish" && <Sea p={p} fish all={all} />}
        {style === "bunny" && animal !== "fish" && (
          <BunnyBar p={p} total={total} done={done} grass={grass} grassOn={grassOn} animal={animal} />
        )}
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
  return <Sea p={p} />;
}

/**
 * Sea water: deep blue with a soft wave on top and only a few slow bubbles. With `fish`, the bar is
 * taller and a fish swims at the front of the water, pushing it along as you tick things off.
 */
function Sea({ p, fish = false, all = false }: { p: number; fish?: boolean; all?: boolean }) {
  const { shown, moving, forward } = useSteady(p);
  const w = fish ? shown : p;
  return (
    <div className={`relative overflow-hidden rounded-full bg-hover ${fish ? "h-6" : "h-4"}`}>
      <div
        className={`dp-sea absolute inset-y-0 left-0 rounded-full ${fish ? "" : "transition-[width] duration-1000 ease-out"}`}
        style={{ width: `${w * 100}%` }}
      >
        <div className="dp-wave absolute inset-x-0 top-0 h-full" />
        <div className="dp-sea-bubbles absolute inset-0" />
      </div>
      {fish && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 ${all && !moving ? "dp-fish-roam" : ""}`}
          style={all && !moving ? undefined : { left: `max(2px, calc(${w * 100}% - 30px))` }}
        >
          <div
            className={moving ? "dp-fish-swim-fast" : "dp-fish-swim"}
            style={{ transform: moving && !forward ? "scaleX(-1)" : undefined }}
          >
            <Fish />
          </div>
        </div>
      )}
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

/** Bar share per second the bunny pulls: the same pace for a small step or a big one. */
const PULL_SPEED = 0.07;
/** Going back (after unticking something) is quicker: the bunny hops back and the bar follows. */
const BACK_SPEED = PULL_SPEED * 4;

/** Moves towards `target` at a steady speed; `moving` is true on the way. */
function useSteady(target: number) {
  const [shown, setShown] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      cur.current = target;
      const t = setTimeout(() => setShown(target), 0);
      return () => clearTimeout(t);
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const d = target - cur.current;
      const step = (d < 0 ? BACK_SPEED : PULL_SPEED) * dt;
      cur.current = Math.abs(d) <= step ? target : cur.current + Math.sign(d) * step;
      setShown(cur.current);
      if (cur.current !== target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { shown, moving: Math.abs(shown - target) > 0.0005, forward: target > shown };
}

function BunnyBar({
  p,
  total,
  done,
  grass,
  grassOn,
  animal,
}: {
  p: number;
  total: number;
  done: number;
  grass: string;
  grassOn: boolean;
  animal: AnimalKind;
}) {
  const { shown, moving, forward } = useSteady(p);
  const free = total === 0 || (done === total && !moving);
  if (free) return <Meadow grass={grass} grassOn={grassOn} animal={animal} />;
  return (
    <div className="relative h-7" style={grassVars(grass)}>
      <div className="absolute inset-x-0 bottom-0 h-2.5 overflow-hidden rounded-full bg-hover">
        <div className="dp-fill h-full rounded-full" style={{ width: `${shown * 100}%` }} />
      </div>
      {/* The animal walks just ahead of the bar with a rope to its end. */}
      <div className="absolute bottom-1.5" style={{ left: `calc(${shown * 100}% - 2px)` }}>
        <svg width="14" height="12" className="absolute -left-1 bottom-0 overflow-visible" aria-hidden>
          <path
            d={moving && forward ? "M0 11 L13 5" : "M0 11 Q7 12 13 6"}
            stroke="var(--muted)"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        <div className="ml-2.5" style={{ transform: moving && !forward ? "scaleX(-1)" : undefined }}>
          <Animal kind={animal} state={moving ? (forward ? "pull" : "hop") : "idle"} />
        </div>
      </div>
    </div>
  );
}

/** The two shades of the bar and grass, as CSS variables. */
function grassVars(color: string): React.CSSProperties {
  if (color === "theme")
    return {
      "--grass-top": "color-mix(in srgb, var(--accent) 70%, white)",
      "--grass-bottom": "var(--accent)",
    } as React.CSSProperties;
  if (/^#[0-9a-f]{3,8}$/i.test(color))
    return { "--grass-top": `color-mix(in srgb, ${color} 70%, white)`, "--grass-bottom": color } as React.CSSProperties;
  return {};
}

/** Nothing (left) to do: the bunny wanders around a bit of grass, with long pauses. */
function Meadow({ grass, grassOn, animal }: { grass: string; grassOn: boolean; animal: AnimalKind }) {
  const [spot, setSpot] = useState({ x: 50, face: 1, hopping: false });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let alive = true;
    const next = () => {
      t = setTimeout(
        () => {
          if (!alive) return;
          setSpot((s) => {
            // A small hop left or right, staying near the middle.
            let dx = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 6);
            if (s.x + dx < 30 || s.x + dx > 70) dx = -dx;
            return { x: s.x + dx, face: dx > 0 ? 1 : -1, hopping: true };
          });
          setTimeout(() => alive && setSpot((s) => ({ ...s, hopping: false })), 1400);
          next();
        },
        3500 + Math.random() * 3500,
      );
    };
    next();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);
  return (
    <div className="relative h-7" style={grassVars(grass)}>
      <div className={`${grassOn ? "dp-grass" : "dp-fill"} absolute inset-x-0 bottom-0 h-2.5 rounded-full`} />
      <div
        className="absolute bottom-1.5 transition-[left] duration-[1400ms] ease-in-out"
        style={{ left: `calc(${spot.x}% - 13px)` }}
      >
        <div style={{ transform: `scaleX(${spot.face})` }}>
          <Animal kind={animal} state={spot.hopping ? "hop" : "idle"} />
        </div>
      </div>
    </div>
  );
}
