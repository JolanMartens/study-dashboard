"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * A climber on a mountain that shows how much of today's list is done.
 * The mountain is drawn from today's date, so every day looks a little different:
 * other colors, other houses, animals and trees. Nothing here is clickable on purpose;
 * it's only something nice to look at while you tick things off.
 */

const W = 400;
const H = 720;
const WINDOW = 330; // visible height when the scene follows the climber

// ---------------------------------------------------------------------
// Random numbers that are the same all day
// ---------------------------------------------------------------------

function seeded(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = { x: number; y: number };

const PALETTES = [
  { rock: "#7d8a99", shade: "#66717f", far: "#a9b6c6", grass: "#7fb069", tree: "#3f7d4e" },
  { rock: "#8d7f73", shade: "#74675d", far: "#c2b5a8", grass: "#9bbf6a", tree: "#4c7a3d" },
  { rock: "#6f8a86", shade: "#5a716d", far: "#a8c1bc", grass: "#86b884", tree: "#2f6b4f" },
  { rock: "#8a8197", shade: "#706882", far: "#b9b1c7", grass: "#8db87a", tree: "#3d6e52" },
  { rock: "#7a8f72", shade: "#62755b", far: "#b0c2a6", grass: "#a3c47a", tree: "#3b6b3a" },
];

type Sky = { top: string; bottom: string; sun: string; night: boolean; label: string };
function skyFor(hour: number): Sky {
  if (hour < 6 || hour >= 21) return { top: "#0f1a3a", bottom: "#33406e", sun: "#f4f1d0", night: true, label: "night" };
  if (hour < 9) return { top: "#8fb8e8", bottom: "#ffd2a8", sun: "#ffb46b", night: false, label: "sunrise" };
  if (hour < 17) return { top: "#7cb7ef", bottom: "#d8ecfb", sun: "#fff3b0", night: false, label: "day" };
  return { top: "#5a5c9e", bottom: "#ffad7a", sun: "#ff8c5a", night: false, label: "sunset" };
}

const EXTRAS = ["houses", "fountain", "rabbit", "goat", "lake", "birds", "deer"] as const;
type Extra = (typeof EXTRAS)[number];

/** Everything about today's mountain, decided by the date. */
function buildScene(day: string) {
  const r = seeded(day);
  const pal = PALETTES[Math.floor(r() * PALETTES.length)];
  const peak: Pt = { x: 170 + r() * 60, y: 70 + r() * 20 };

  // The mountain outline: up the left side to the peak, down the right side.
  const left: Pt[] = [];
  const right: Pt[] = [];
  const steps = 9;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = H - t * (H - peak.y);
    const jitter = (r() - 0.5) * 26 * (1 - t);
    left.push({ x: -30 + t * (peak.x + 30) + jitter, y });
    right.push({ x: W + 30 - t * (W + 30 - peak.x) + (r() - 0.5) * 26 * (1 - t), y });
  }
  left[left.length - 1] = peak;
  right[right.length - 1] = peak;
  const outline = [...left, ...right.reverse()];

  // How wide the mountain is at a height, so the path and things stay on it.
  const halfAt = (y: number) => ((y - peak.y) / (H - peak.y)) * ((W + 60) / 2);

  // A zigzag path from the meadow to the top.
  const legs = 7 + Math.floor(r() * 3);
  const path: Pt[] = [{ x: W / 2 + (r() - 0.5) * 40, y: H - 18 }];
  for (let i = 1; i < legs; i++) {
    const y = H - 18 - (i / legs) * (H - 18 - peak.y - 14);
    const side = i % 2 ? -1 : 1;
    const reach = halfAt(y) * (0.35 + r() * 0.25);
    path.push({ x: peak.x + side * reach, y });
  }
  path.push({ x: peak.x, y: peak.y + 10 });

  // Snow on top, with a ragged lower edge.
  const snowLine = peak.y + 70 + r() * 50;
  const snow: Pt[] = [peak];
  const sw = halfAt(snowLine);
  for (let i = 0; i <= 6; i++) {
    const x = peak.x + sw - (i / 6) * 2 * sw;
    snow.push({ x, y: snowLine + (i % 2 ? 14 : -4) + r() * 10 });
  }

  // Far mountains behind.
  const ridge = (base: number, amp: number) => {
    const pts: Pt[] = [{ x: 0, y: H }];
    for (let x = 0; x <= W; x += 40) pts.push({ x, y: base - r() * amp });
    pts.push({ x: W, y: H });
    return pts;
  };
  const far1 = ridge(330, 120);
  const far2 = ridge(430, 90);

  // Pine trees on the lower slopes, never on the path.
  const trees: (Pt & { s: number })[] = [];
  for (let i = 0; i < 26; i++) {
    const y = H - 30 - r() * 260;
    const hw = halfAt(y) * 0.9;
    const x = peak.x + (r() * 2 - 1) * hw;
    if (path.some((p) => Math.abs(p.x - x) < 16 && Math.abs(p.y - y) < 16)) continue;
    trees.push({ x, y, s: 0.7 + r() * 0.6 });
  }
  trees.sort((a, b) => a.y - b.y);

  // Two to four extras today.
  const pool = [...EXTRAS];
  const extras = new Set<Extra>();
  const n = 2 + Math.floor(r() * 3);
  while (extras.size < n) extras.add(pool[Math.floor(r() * pool.length)]);

  const clouds = Array.from({ length: 11 }, (_, i) => ({
    // More clouds the higher you go.
    y: peak.y - 30 + Math.pow(r(), 1.8) * (H * 0.62),
    x: r() * W,
    s: 0.6 + r() * 0.9,
    speed: 40 + r() * 70,
    delay: -r() * 100,
    o: 0.55 + r() * 0.35,
    key: i,
  }));
  const stars = Array.from({ length: 40 }, () => ({ x: r() * W, y: r() * 360, r: 0.4 + r() * 1.1, d: r() * 4 }));
  const flowers = Array.from({ length: 30 }, () => ({
    x: r() * W,
    y: H - 6 - r() * 50,
    c: ["#f6c445", "#f28ab2", "#ffffff", "#b490f5"][Math.floor(r() * 4)],
  }));
  const hat = ["#e4572e", "#2e86de", "#f2a541", "#8e44ad", "#16a085"][Math.floor(r() * 5)];
  const sunX = 40 + r() * 60;
  const side = () => (r() > 0.5 ? 1 : -1);
  const sides = { houses: side(), fountain: side(), deer: side() };
  return { sides, pal, peak, outline, path, snow, far1, far2, trees, extras, clouds, stars, flowers, hat, sunX };
}

// ---------------------------------------------------------------------
// Walking along the path
// ---------------------------------------------------------------------

function pathLength(path: Pt[]) {
  let total = 0;
  const seg: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const d = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    seg.push(d);
    total += d;
  }
  return { total, seg };
}
function pointAt(path: Pt[], t: number): Pt & { dir: number } {
  const { total, seg } = pathLength(path);
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
      const a = path[i];
      const b = path[i + 1];
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dir: b.x >= a.x ? 1 : -1 };
    }
    d -= seg[i];
  }
  const last = path[path.length - 1];
  return { ...last, dir: 1 };
}

const pts = (p: Pt[]) => p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");

/** Eases the climber to a new spot along the path (so it walks the zigzag instead of flying). */
function useWalk(target: number) {
  const [shown, setShown] = useState(target);
  const [moving, setMoving] = useState(false);
  const from = useRef(target);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = from.current;
    if (reduce || Math.abs(target - start) < 0.001) {
      from.current = target;
      const t = setTimeout(() => setShown(target), 0);
      return () => clearTimeout(t);
    }
    const dur = 900 + Math.abs(target - start) * 1800;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const v = start + (target - start) * e;
      from.current = v;
      setShown(v);
      setMoving(k < 1);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { shown, moving };
}

// ---------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------

export function Mountain({
  day,
  done,
  total,
  clouds = true,
  whole = false,
}: {
  day: string;
  done: number;
  total: number;
  clouds?: boolean;
  /** Show the whole mountain instead of a window that follows the climber. */
  whole?: boolean;
}) {
  const scene = useMemo(() => buildScene(day), [day]);
  const [hour, setHour] = useState(12);
  useEffect(() => {
    const set = () => setHour(new Date().getHours());
    const t = setTimeout(set, 0);
    const id = setInterval(set, 5 * 60000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, []);
  const sky = skyFor(hour);
  const progress = total ? done / total : 0;
  const { shown, moving } = useWalk(progress);
  const me = pointAt(scene.path, shown);
  const atTop = progress >= 1 && !moving;

  // Follow the climber: keep them a bit below the middle of the window.
  const offset = whole ? 0 : Math.max(0, Math.min(H - WINDOW, me.y - WINDOW * 0.6));
  const { pal, peak, path, extras } = scene;
  const goatAt = pointAt(path, 0.56);
  const nearGoat = Math.abs(shown - 0.56) < 0.07;

  return (
    <div
      className="mtn relative w-full overflow-hidden rounded-xl"
      style={{ aspectRatio: whole ? `${W} / ${H}` : `${W} / ${WINDOW}` }}
      role="img"
      aria-label={`${done} of ${total} done today`}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="absolute left-0 w-full"
        style={{ top: 0, transform: `translateY(-${(offset / H) * 100}%)`, transition: "transform 1.4s ease-in-out" }}
      >
        <defs>
          <linearGradient id="mtn-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sky.top} />
            <stop offset="0.75" stopColor={sky.bottom} />
          </linearGradient>
          <linearGradient id="mtn-rock" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0.45" stopColor={pal.rock} />
            <stop offset="0.55" stopColor={pal.shade} />
          </linearGradient>
          <linearGradient id="mtn-meadow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={pal.grass} stopOpacity="0" />
            <stop offset="0.4" stopColor={pal.grass} stopOpacity="0.85" />
            <stop offset="1" stopColor={pal.grass} />
          </linearGradient>
          <clipPath id="mtn-clip">
            <polygon points={pts(scene.outline)} />
          </clipPath>
        </defs>

        <rect width={W} height={H} fill="url(#mtn-sky)" />
        {sky.night &&
          scene.stars.map((s, i) => (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#fff"
              className="mtn-anim mtn-twinkle"
              style={{ animationDelay: `${s.d}s` }}
            />
          ))}
        <circle cx={scene.sunX} cy={60} r={sky.night ? 16 : 22} fill={sky.sun} opacity={0.95} />
        {sky.night && <circle cx={scene.sunX + 7} cy={55} r={14} fill={sky.top} />}

        {extras.has("birds") && !sky.night && (
          <g className="mtn-anim mtn-birds" stroke="#3b3b4f" strokeWidth={1.4} fill="none" strokeLinecap="round">
            <path d="M0 0 q5 -5 10 0 q5 -5 10 0" transform="translate(0 150)" />
            <path d="M0 0 q4 -4 8 0 q4 -4 8 0" transform="translate(26 162)" />
            <path d="M0 0 q4 -4 8 0 q4 -4 8 0" transform="translate(14 176)" />
          </g>
        )}

        <polygon points={pts(scene.far1)} fill={pal.far} opacity={0.55} />
        <polygon points={pts(scene.far2)} fill={pal.far} opacity={0.8} />

        {/* The mountain */}
        <polygon points={pts(scene.outline)} fill="url(#mtn-rock)" />
        <g clipPath="url(#mtn-clip)">
          <polygon points={pts(scene.snow)} fill="#f7f9fc" />
          <rect x={0} y={H - 300} width={W} height={300} fill="url(#mtn-meadow)" />
          {/* The path */}
          <polyline
            points={pts(path)}
            fill="none"
            stroke="#f3e6c8"
            strokeOpacity={0.9}
            strokeWidth={5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points={pts(path)}
            fill="none"
            stroke="#bfa77a"
            strokeWidth={1.2}
            strokeDasharray="2 6"
            strokeLinecap="round"
          />
          {scene.trees.map((t, i) => (
            <g key={i} transform={`translate(${t.x} ${t.y}) scale(${t.s})`}>
              <rect x={-1.5} y={0} width={3} height={6} fill="#6b4f36" />
              <polygon points="0,-18 -8,2 8,2" fill={pal.tree} />
              <polygon points="0,-24 -6,-8 6,-8" fill={pal.tree} />
            </g>
          ))}
          {scene.flowers.map((f, i) => (
            <circle key={i} cx={f.x} cy={f.y} r={1.6} fill={f.c} />
          ))}
        </g>

        {extras.has("lake") && (
          <g transform={`translate(${W * 0.18} ${H - 26})`}>
            <ellipse rx={42} ry={9} fill="#6fb3dd" />
            <ellipse rx={30} ry={4} cy={-1} fill="#a9d6f0" opacity={0.7} className="mtn-anim mtn-shimmer" />
          </g>
        )}
        {extras.has("houses") && <Houses at={pointAt(path, 0.1)} side={scene.sides.houses} />}
        {extras.has("fountain") && <Fountain at={pointAt(path, 0.3)} side={scene.sides.fountain} />}
        {extras.has("rabbit") && <Rabbit x={W * 0.7} y={H - 20} />}
        {extras.has("deer") && <Deer at={pointAt(path, 0.22)} side={scene.sides.deer} />}
        {extras.has("goat") && <Goat at={goatAt} petted={nearGoat && !moving} />}

        {/* The flag at the top */}
        <g transform={`translate(${peak.x} ${peak.y + 2})`}>
          <line x1={0} y1={0} x2={0} y2={-26} stroke="#5b4636" strokeWidth={1.6} />
          <path d="M0 -26 L16 -21 L0 -16 Z" fill={scene.hat} className="mtn-anim mtn-flag" />
        </g>

        {/* Clouds drift past; there are more of them higher up */}
        {clouds &&
          scene.clouds.map((c) => (
            <g
              key={c.key}
              className="mtn-anim mtn-drift"
              style={{ animationDuration: `${c.speed}s`, animationDelay: `${c.delay}s` }}
            >
              <g transform={`translate(${c.x - W} ${c.y}) scale(${c.s})`} opacity={c.o}>
                <ellipse cx={0} cy={0} rx={22} ry={9} fill="#fff" />
                <ellipse cx={14} cy={-6} rx={14} ry={10} fill="#fff" />
                <ellipse cx={-12} cy={-4} rx={12} ry={8} fill="#fff" />
              </g>
            </g>
          ))}

        <Climber at={me} moving={moving} top={atTop} hat={scene.hat} />
      </svg>
    </div>
  );
}

function Climber({ at, moving, top, hat }: { at: Pt & { dir: number }; moving: boolean; top: boolean; hat: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y - 2}) scale(${at.dir} 1)`}>
      <g className={moving ? "mtn-anim mtn-bob" : ""}>
        <ellipse cx={0} cy={2} rx={6} ry={1.6} fill="#000" opacity={0.18} />
        {/* legs */}
        <line x1={-1} y1={-6} x2={-3} y2={1} stroke="#34495e" strokeWidth={2} strokeLinecap="round" />
        <line x1={1} y1={-6} x2={3} y2={1} stroke="#34495e" strokeWidth={2} strokeLinecap="round" />
        {/* backpack and body */}
        <rect x={-6} y={-15} width={4.5} height={7} rx={1.5} fill="#c0392b" />
        <rect x={-2.5} y={-15} width={5} height={10} rx={2} fill="#f39c12" />
        {/* arms: up at the top, otherwise holding a stick */}
        {top ? (
          <>
            <line x1={-1} y1={-13} x2={-5} y2={-21} stroke="#f0c7a0" strokeWidth={1.6} strokeLinecap="round" />
            <line x1={1.5} y1={-13} x2={5} y2={-21} stroke="#f0c7a0" strokeWidth={1.6} strokeLinecap="round" />
          </>
        ) : (
          <>
            <line x1={1.5} y1={-12} x2={5} y2={-8} stroke="#f0c7a0" strokeWidth={1.6} strokeLinecap="round" />
            <line x1={5.5} y1={-14} x2={6.5} y2={1} stroke="#7a5a3a" strokeWidth={1.1} strokeLinecap="round" />
          </>
        )}
        <circle cx={0} cy={-18.5} r={3.4} fill="#f0c7a0" />
        <path d="M-3.6 -19 a3.6 3.6 0 0 1 7.2 0 Z" fill={hat} />
      </g>
    </g>
  );
}

function Houses({ at, side }: { at: Pt; side: number }) {
  const house = (x: number, y: number, s: number, roof: string) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-8} y={-10} width={16} height={11} fill="#f4ede1" />
      <polygon points="-10,-10 0,-19 10,-10" fill={roof} />
      <rect x={-2} y={-5} width={4} height={6} fill="#8a6a4a" />
      <rect x={4} y={-17} width={3} height={6} fill="#8d8d8d" />
      <g className="mtn-anim mtn-smoke">
        <circle cx={5.5} cy={-21} r={2} fill="#fff" opacity={0.7} />
      </g>
    </g>
  );
  return (
    <g transform={`translate(${at.x + side * 46} ${at.y})`}>
      {house(0, 0, 1, "#c0392b")}
      {house(side * 24, 6, 0.85, "#2c6e9e")}
    </g>
  );
}

function Fountain({ at, side }: { at: Pt; side: number }) {
  return (
    <g transform={`translate(${at.x + side * 36} ${at.y + 4})`}>
      <ellipse rx={13} ry={4} fill="#cfd6dd" />
      <ellipse rx={10} ry={2.6} cy={-1} fill="#7cc3ea" />
      <rect x={-1.5} y={-12} width={3} height={11} fill="#cfd6dd" />
      {[-5, 0, 5].map((dx, i) => (
        <circle
          key={i}
          cx={dx * 0.3}
          cy={-13}
          r={1.3}
          fill="#7cc3ea"
          className="mtn-anim mtn-drop"
          style={{ "--dx": `${dx}px`, animationDelay: `${i * 0.35}s` } as React.CSSProperties}
        />
      ))}
    </g>
  );
}

function Rabbit({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="mtn-anim mtn-hop">
        <ellipse cx={0} cy={-4} rx={5} ry={3.5} fill="#eee6dc" />
        <circle cx={4.5} cy={-7} r={2.6} fill="#eee6dc" />
        <ellipse cx={4} cy={-12} rx={0.9} ry={3} fill="#eee6dc" />
        <ellipse cx={5.6} cy={-12} rx={0.9} ry={3} fill="#eee6dc" />
        <circle cx={-5} cy={-4} r={1.4} fill="#fff" />
        <circle cx={5.4} cy={-7.4} r={0.5} fill="#333" />
      </g>
    </g>
  );
}

function Deer({ at, side }: { at: Pt; side: number }) {
  return (
    <g transform={`translate(${at.x + side * 52} ${at.y + 2}) scale(${side} 1)`}>
      <g className="mtn-anim mtn-graze">
        <rect x={-7} y={-12} width={13} height={6} rx={3} fill="#a8794f" />
        <line x1={-5} y1={-7} x2={-5} y2={0} stroke="#7d5a3a" strokeWidth={1.4} />
        <line x1={4} y1={-7} x2={4} y2={0} stroke="#7d5a3a" strokeWidth={1.4} />
        <path d="M5 -11 L9 -17 L11 -16 L8 -10 Z" fill="#a8794f" />
        <path d="M9 -17 l-1 -4 M9 -17 l2 -4" stroke="#7d5a3a" strokeWidth={0.9} />
      </g>
    </g>
  );
}

function Goat({ at, petted }: { at: Pt; petted: boolean }) {
  return (
    <g transform={`translate(${at.x + 18} ${at.y})`}>
      <g className="mtn-anim mtn-walk">
        <rect x={-7} y={-10} width={13} height={6.5} rx={3} fill="#f3efe8" />
        <line x1={-5} y1={-4} x2={-5} y2={1} stroke="#8c8277" strokeWidth={1.4} />
        <line x1={4} y1={-4} x2={4} y2={1} stroke="#8c8277" strokeWidth={1.4} />
        <circle cx={7.5} cy={-11} r={2.8} fill="#f3efe8" />
        <path d="M7 -13.5 q-2 -3 -4 -2" stroke="#8c8277" strokeWidth={1} fill="none" />
        <path d="M9 -8.5 l0.5 2.5" stroke="#d8d0c4" strokeWidth={1.2} />
      </g>
      {petted && (
        <g className="mtn-anim mtn-heart">
          <path d="M0 -20 c-2 -3 -6 -1 -4 2 l4 4 l4 -4 c2 -3 -2 -5 -4 -2 z" fill="#ef5b7a" />
        </g>
      )}
    </g>
  );
}

/** A thin strip with a tiny climber, for when you don't want the whole picture. */
export function MountainStrip({ done, total }: { done: number; total: number }) {
  const p = total ? done / total : 0;
  return (
    <div className="relative h-10 w-full" role="img" aria-label={`${done} of ${total} done today`}>
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-hover" />
      <div
        className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-accent transition-[width] duration-700"
        style={{ width: `${p * 100}%` }}
      />
      <span
        className="absolute top-1/2 -translate-x-1/2 -translate-y-[85%] text-lg transition-[left] duration-700"
        style={{ left: `${Math.max(3, Math.min(97, p * 100))}%` }}
      >
        {p >= 1 ? "🙌" : "🧗"}
      </span>
      <span className="absolute top-1/2 right-0 -translate-y-[80%] text-lg">🏔️</span>
    </div>
  );
}
