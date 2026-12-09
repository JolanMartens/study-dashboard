"use client";

import { useEffect, useMemo, useState } from "react";
import { useData } from "@/lib/data";

/**
 * Christmas touches for the Christmas themes: falling snow, a string of lights under the top bar,
 * a little emoji next to each page title and in the menu, and a countdown to Christmas.
 * Everything here only shows while a Christmas theme is picked.
 */

export const isFestiveTheme = (theme?: string | null) => !!theme && theme.startsWith("christmas");

/** True while a Christmas theme is on. */
export function useFestive() {
  const { profile } = useData();
  return isFestiveTheme(profile?.theme);
}

/** Menu emoji per page (also used next to the page titles, see globals.css). */
export const FESTIVE_EMOJI: Record<string, string> = {
  "/": "🎄",
  "/day": "⛄",
  "/courses": "🎁",
  "/timetable": "🔔",
  "/exams": "⭐",
  "/stats": "🦌",
  "/social": "🍪",
  "/settings": "🧦",
};

/** Sets data-page on <html> so the page title can get its emoji, whatever the page. */
export function usePageAttribute(path: string) {
  useEffect(() => {
    const page = path === "/" ? "dashboard" : path.split("/")[1] || "dashboard";
    document.documentElement.dataset.page = page;
  }, [path]);
}

/** Gently falling snow over the whole app. Never catches clicks; off with reduced motion. */
export function Snow() {
  const { profile } = useData();
  const festive = isFestiveTheme(profile?.theme);
  // Made once on the client, so every flake keeps its place, size and speed.
  const [flakes] = useState(() =>
    Array.from({ length: 36 }, (_, i) => ({
      left: (i * 37 + Math.random() * 20) % 100,
      size: 3 + Math.random() * 5,
      duration: 9 + Math.random() * 12,
      delay: -Math.random() * 20,
      drift: (Math.random() - 0.5) * 60,
      opacity: 0.45 + Math.random() * 0.45,
    })),
  );
  if (!festive || profile?.snow === false) return null;
  return (
    <div className="festive-snow pointer-events-none fixed inset-0 z-[5] overflow-hidden print:hidden" aria-hidden>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="festive-flake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const BULBS = ["#e63946", "#f4c430", "#2a9d5c", "#3a86ff", "#ff7eb6"];

/** A string of twinkling lights along the bottom of the top bar. */
export function FestiveLights() {
  const festive = useFestive();
  if (!festive) return null;
  return (
    <div className="festive-lights pointer-events-none absolute inset-x-0 -bottom-[7px] h-3 print:hidden" aria-hidden>
      <svg className="absolute inset-x-0 top-0 h-3 w-full" preserveAspectRatio="none" viewBox="0 0 100 6">
        <path
          d="M0 1 Q2.5 4 5 1 T10 1 T15 1 T20 1 T25 1 T30 1 T35 1 T40 1 T45 1 T50 1 T55 1 T60 1 T65 1 T70 1 T75 1 T80 1 T85 1 T90 1 T95 1 T100 1"
          fill="none"
          stroke="var(--muted)"
          strokeOpacity="0.45"
          strokeWidth="0.25"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex h-full justify-around">
        {Array.from({ length: 40 }, (_, i) => (
          <span
            key={i}
            className={`festive-bulb ${i >= 20 ? "max-md:hidden" : ""}`}
            style={{
              background: BULBS[i % BULBS.length],
              color: BULBS[i % BULBS.length],
              animationDelay: `${(i % 7) * 0.35}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** "🎅 16 days to Christmas" in the top bar during Advent, "Merry Christmas!" on the days themselves. */
export function ChristmasCountdown() {
  const festive = useFestive();
  const days = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let xmas = new Date(now.getFullYear(), 11, 25);
    if (today > new Date(now.getFullYear(), 11, 26)) xmas = new Date(now.getFullYear() + 1, 11, 25);
    return Math.round((xmas.getTime() - today.getTime()) / 86400000);
  }, []);
  if (!festive || days > 40) return null;
  const text = days <= 0 ? "Merry Christmas!" : days === 1 ? "Christmas Eve tomorrow" : `${days} days to Christmas`;
  return (
    <span
      className="hidden items-center gap-1 whitespace-nowrap rounded-full border border-line px-2.5 py-1 text-xs font-medium lg:flex"
      title={text}
    >
      <span aria-hidden>{days <= 0 ? "🎄" : "🎅"}</span>
      <span className="hidden 2xl:inline">{text}</span>
      <span className="2xl:hidden tabular-nums">{days <= 0 ? "🎁" : `${days}d`}</span>
    </span>
  );
}
