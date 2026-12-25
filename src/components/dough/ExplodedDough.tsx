"use client";

import { useEffect, useRef, useState } from "react";
import { confetti } from "@/lib/confetti";
import { useT } from "@/lib/useT";
import { CHIPS, CHIP_CENTER, DOUGH } from "./shapes";

/*
 * A scoop that swells up and explodes: chunks of cookie dough fly over the whole screen, stick to it and drip down.
 * They stay off the text (the children). Drag over them to wipe the screen clean. With reduced motion everything
 * is already on the screen and nothing moves.
 */

const SVG = "http://www.w3.org/2000/svg";
const SWELL_MS = 750;
/** How far from the pointer dough still gets wiped off, in pixels. */
const WIPE_REACH = 26;
/** The last few bits (they can hide behind a menu) come off by themselves. */
const LAST_BITS = 5;

type Splat = { el: SVGGElement; x: number; y: number; r: number };

const between = (min: number, max: number) => min + Math.random() * (max - min);

function add<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  tag: K,
  attributes: Record<string, string | number>,
) {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
  parent.appendChild(el);
  return el;
}

/** A lumpy closed shape around 0,0: a circle with a few soft waves in its edge. */
function blob(r: number) {
  const waves = (r > 20 ? [2, 3, 5, 7] : [2, 3]).map((times) => ({
    times,
    height: between(0.05, 0.13),
    start: Math.random() * Math.PI * 2,
  }));
  const count = r > 20 ? 28 : 10;
  const points = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const far = r * waves.reduce((sum, w) => sum + w.height * Math.sin(a * w.times + w.start), 0.9);
    return [Math.cos(a) * far, Math.sin(a) * far];
  });
  const at = (i: number) => points[(i + count) % count];
  let d = `M${at(0)
    .map((v) => v.toFixed(1))
    .join(" ")}`;
  for (let i = 0; i < count; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6];
    d += `C${[...c, p2[1] - (p3[1] - p1[1]) / 6, ...p2].map((v) => v.toFixed(1)).join(" ")}`;
  }
  return `${d}Z`;
}

/** A drip hanging down from 0,0: wide where it leaves the dough, with a drop at the end. */
function dripShape(width: number, long: number) {
  const neck = width * 0.3;
  const drop = width * 0.42;
  const end = long - drop;
  return (
    `M${-width} 0C${-neck} ${long * 0.12} ${-neck} ${long * 0.3} ${-neck} ${end * 0.75}` +
    `C${-neck} ${end * 0.9} ${-drop} ${end * 0.92} ${-drop} ${end}A${drop} ${drop} 0 0 0 ${drop} ${end}` +
    `C${drop} ${end * 0.92} ${neck} ${end * 0.9} ${neck} ${end * 0.75}` +
    `C${neck} ${long * 0.3} ${neck} ${long * 0.12} ${width} 0Z`
  );
}

export function ExplodedDough({ children }: { children: React.ReactNode }) {
  const t = useT();
  const mess = useRef<SVGSVGElement>(null);
  const scoop = useRef<SVGGElement>(null);
  const remains = useRef<SVGGElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [clean, setClean] = useState(false);

  useEffect(() => {
    const layer = mess.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let splats: Splat[] = [];
    let exploded = false;

    const explode = () => {
      exploded = true;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const size = Math.max(0.5, Math.min(1.25, Math.sqrt(w * h) / 1000));
      const from = scoop.current!.getBoundingClientRect();
      const startX = from.left + from.width / 2;
      const startY = from.top + from.height / 2;
      const box = content.current!.getBoundingClientRect();
      const stage = scoop.current!.ownerSVGElement!.getBoundingClientRect();
      // Kept free: the text and what's left of the scoop
      const text = { left: box.left, right: box.right, bottom: box.bottom, top: stage.top + stage.height * 0.45 };
      const top = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
      scoop.current!.style.display = "none";
      remains.current!.style.display = "";

      const gap = (x: number, y: number) =>
        Math.hypot(Math.max(text.left - x, 0, x - text.right), Math.max(text.top - y, 0, y - text.bottom));

      const throwSplat = (r: number) => {
        // Somewhere it doesn't cover the text and, for the bigger ones, not on top of another big one
        let x = 0;
        let y = 0;
        let free = false;
        for (let i = 0; i < 40 && !free; i++) {
          x = between(0, w);
          y = between(top, h);
          free =
            gap(x, y) > r * 1.35 + 8 &&
            splats.every((s) => Math.hypot(s.x - x, s.y - y) > (s.r + r) * (r > 20 * size ? 0.95 : 0.6));
        }
        if (!free) return;

        const el = add(layer, "g", { class: "dough-splat", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
        const body = add(el, "g", {});

        if (r > 24 * size) {
          const besideText = x < text.left - r || x > text.right + r || y > text.bottom;
          const room = besideText ? Infinity : text.top - y - 12;
          for (const side of [-0.42, 0.05, 0.45]) {
            if (Math.random() < 0.45) continue;
            const long = Math.min(r * between(1.25, 1.75), room);
            if (long < r * 1.15) continue;
            const place = add(body, "g", { transform: `translate(${(r * (side + between(-0.1, 0.1))).toFixed(1)} 0)` });
            const drip = add(place, "path", { d: dripShape(r * between(0.24, 0.34), long) });
            if (!still)
              drip.animate([{ transform: "scaleY(0.4)" }, { transform: "scaleY(1)" }], {
                duration: between(3000, 8000),
                delay: between(400, 1500),
                easing: "cubic-bezier(.2,.6,.3,1)",
                fill: "backwards",
              });
          }
        }

        const shape = blob(r);
        // A darker one just below gives it some thickness
        add(body, "path", { d: shape, class: "dough-under", transform: `translate(0 ${(r * 0.07 + 1).toFixed(1)})` });
        add(body, "path", { d: shape });
        if (r > 20 * size) {
          for (let i = 0; i < Math.round(r / 26); i++) {
            const a = Math.random() * Math.PI * 2;
            const far = r * between(1.35, 1.65);
            const cx = Math.cos(a) * far;
            const cy = Math.sin(a) * far;
            if (gap(x + cx, y + cy) > 14) add(body, "circle", { cx, cy, r: r * between(0.06, 0.14) });
          }
          const turn = Math.random() * Math.PI * 2;
          const chips = Math.min(4, Math.round(r / (size * 26)));
          for (let i = 0; i < chips; i++) {
            const a = turn + (i / chips) * Math.PI * 2;
            const far = chips === 1 ? 0 : r * between(0.32, 0.52);
            const spot = `translate(${Math.cos(a) * far} ${Math.sin(a) * far}) rotate(${Math.random() * 360})`;
            add(body, "path", {
              d: CHIPS[0],
              class: "dough-chip",
              transform: `${spot} scale(${(size * between(0.65, 0.9)).toFixed(2)}) ${CHIP_CENTER}`,
            });
          }
        }

        if (!still) {
          const dx = startX - x;
          const dy = startY - y;
          const time = 180 + Math.hypot(dx, dy) * between(0.35, 0.6);
          body.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(0.25)`, easing: "cubic-bezier(.2,.7,.5,1)" },
              { transform: "translate(0, 0) scale(0.8)", offset: 0.72 },
              { transform: "scale(1.18)", offset: 0.84 },
              { transform: "scale(1)" },
            ],
            { duration: time / 0.72, fill: "backwards" },
          );
        }
        splats.push({ el, x, y, r });
      };

      for (let i = 0; i < 13; i++) throwSplat(between(62, 105) * size);
      for (let i = 0; i < 24; i++) throwSplat(between(26, 52) * size);
      for (let i = 0; i < 44; i++) throwSplat(between(5, 15) * size);
    };

    /** Wiped dough. It's only removed when the pointer goes up: a touch ends when the thing it started on is gone. */
    let wiped: Splat[] = [];
    const fall = (s: Splat) => {
      wiped.push(s);
      s.el.style.pointerEvents = "none";
      if (still) {
        s.el.style.display = "none";
        return;
      }
      s.el.animate(
        [
          { transform: `translate(${s.x}px, ${s.y}px) scale(1.08, 0.9)` },
          {
            transform: `translate(${s.x + between(-60, 60)}px, ${window.innerHeight + s.r * 4}px) rotate(${between(-90, 90)}deg)`,
          },
        ],
        { duration: between(500, 850), easing: "cubic-bezier(.5,0,.9,.6)", fill: "forwards" },
      ).onfinish = () => (s.el.style.display = "none");
    };
    const wipe = (x: number, y: number) => {
      if (!splats.length) return;
      const hit = (s: Splat) => Math.hypot(s.x - x, s.y - y) <= s.r + WIPE_REACH;
      splats.filter(hit).forEach(fall);
      splats = splats.filter((s) => !hit(s));
      if (splats.length > LAST_BITS) return;
      splats.forEach(fall);
      splats = [];
      setClean(true);
      const box = content.current!.getBoundingClientRect();
      confetti({ x: box.left + box.width / 2, y: box.top }, "big");
    };

    // Wiping: from pressing down until letting go. Fast moves skip pixels, so the line in between counts too.
    let from: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      const on = e.target as Element;
      if (!exploded || on.closest?.("a, button, summary, details, header, nav")) return;
      // On a touch screen, a swipe that starts next to the dough scrolls the page
      if (e.pointerType !== "mouse" && !on.closest?.(".dough-splat")) return;
      from = { x: e.clientX, y: e.clientY };
      wipe(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (!from) return;
      const steps = Math.ceil(Math.hypot(e.clientX - from.x, e.clientY - from.y) / WIPE_REACH);
      for (let i = 1; i <= steps; i++)
        wipe(from.x + ((e.clientX - from.x) * i) / steps, from.y + ((e.clientY - from.y) * i) / steps);
      from = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => {
      from = null;
      const done = wiped;
      wiped = [];
      window.setTimeout(() => done.forEach((s) => s.el.remove()), 1000);
    };
    const whileWiping = (e: Event) => {
      if (from) e.preventDefault();
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener("pointerdown", onDown, { signal });
    window.addEventListener("pointermove", onMove, { signal });
    window.addEventListener("pointerup", onUp, { signal });
    window.addEventListener("pointercancel", onUp, { signal });
    // No scrolling or selecting text while wiping
    window.addEventListener("touchmove", whileWiping, { signal, passive: false });
    window.addEventListener("selectstart", whileWiping, { signal });

    if (!still) {
      const shake = [-3, 4, -5, 6, -7, 7, -8, 8];
      scoop.current!.animate(
        [
          { transform: "scale(1)" },
          ...shake.map((turn, i) => ({ transform: `rotate(${turn}deg) scale(${1 + (i + 1) * 0.045})` })),
          { transform: "scale(1.55)" },
        ],
        { duration: SWELL_MS, easing: "ease-in", fill: "forwards" },
      );
    }
    const fuse = window.setTimeout(explode, still ? 0 : SWELL_MS);

    return () => {
      window.clearTimeout(fuse);
      listeners.abort();
      layer.replaceChildren();
    };
  }, []);

  return (
    <>
      <svg ref={mess} className="dough-mess pointer-events-none fixed inset-0 z-20 h-full w-full" aria-hidden />
      <div className="pointer-events-none relative z-[21] flex flex-col items-center">
        <svg viewBox="-150 -110 300 215" className="dough-boom mb-6 w-52 overflow-visible sm:w-60" aria-hidden>
          <g ref={scoop}>
            <path d={DOUGH} />
            {CHIPS.map((d) => (
              <path key={d} d={d} className="dough-chip" />
            ))}
          </g>
          {/* What's left of it: the bottom, torn open */}
          <g ref={remains} style={{ display: "none" }}>
            <clipPath id="dough-torn">
              <path d="M-150 110V-20L-122 -12L-104 18L-88 -8L-70 30L-48 12L-30 44L-8 26L12 50L34 20L52 36L70 -4L88 24L106 -14L124 6L150 -16V110Z" />
            </clipPath>
            <path d="M-96 18Q0 -34 98 14L70 62H-72Z" className="dough-inside" />
            <g clipPath="url(#dough-torn)">
              <path d={DOUGH} />
              <path d={CHIPS[0]} className="dough-chip" transform="translate(-78 30)" />
              <path d={CHIPS[0]} className="dough-chip" transform="translate(34 32) rotate(24)" />
            </g>
          </g>
        </svg>
        <div ref={content} className="pointer-events-auto flex flex-col items-center">
          {children}
          <p className="mt-5 text-xs text-muted" aria-hidden>
            {clean ? t("All clean, thank you!") : t("Drag over the dough to wipe your screen clean.")}
          </p>
        </div>
      </div>
    </>
  );
}
