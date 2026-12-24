"use client";

import { useEffect, useRef } from "react";

/*
 * The 404 with the cookie-dough scoop as its 0. The scoop drops in, rolls between the two 4s, squishes against them
 * and settles. Hovering makes it hop; clicking it (or Enter) drops a chocolate chip off the bottom of the screen.
 *
 * It's a small simulation instead of CSS keyframes, so a hop or click halfway through a roll carries on from there.
 * Distances are in the drawing's units, times in seconds. With reduced motion the scoop just sits there.
 */

// Traced from public/brand/mark.png, centered on 0,0.
const DOUGH =
  "M-28.1 92.8C-25.9 92.4 -20.3 90.9 -15.7 89.4C-1.2 84.8 2.3 84.8 17.3 89.6C38.6 96.5 49.7 94.5 65.9 81C74 74.3 76.9 73.3 87.3 73.3C117.2 73.2 130.5 43.5 110.1 22.4C104.2 16.4 104.3 16.6 103.8 5.8C102.6 -21.1 92.8 -43.9 74.4 -62.6C10.5 -127.2 -99.6 -85 -103.3 5.5C-103.8 16.5 -103.7 16.3 -109.9 22.7C-130.3 43.8 -117.5 71.9 -86.7 73.2C-75.1 73.7 -73.2 74.4 -65.9 80.8C-53.7 91.4 -41.9 95.2 -28.1 92.8Z";
const CHIPS = [
  "M24.3 43.3C46.6 39.7 52 28.1 36.2 17.9C25 10.6 18 11.2 16.7 19.5C16.4 21.4 15.4 25.1 14.5 27.9C10.3 40.4 13.3 45.1 24.3 43.3Z",
  "M-40.3 3C-35.2 1 -34.6 -3 -38.3 -12.5C-39.6 -15.8 -40.9 -19.7 -41.2 -21C-43.6 -30.7 -50.3 -30.5 -60.2 -20.5C-70.5 -10.2 -71.2 -2.5 -62.1 1.3C-56.4 3.7 -44.5 4.6 -40.3 3Z",
  "M40.9 -33C45.7 -35 46.1 -41.8 42.2 -52.6C38.1 -63.7 33.5 -66.5 27.6 -61.3C26.1 -60.1 23 -58 20.7 -56.8C11.2 -51.8 8.8 -47.8 12.2 -43.1C17.1 -36.3 34.4 -30.2 40.9 -33Z",
];
/** Middle of the first chip, so a falling one spins around itself. */
const CHIP_CENTER = "translate(-28 -28)";
/** A 4 in the style of the wordmark's letters, 188 wide and 250 high. */
const FOUR = "M106 0H152V162H188V196H152V250H116V196H0V164ZM116 162V51L44 162Z";

const WIDTH = 780;
const FLOOR = 262;
const WALL_LEFT = 208;
const WALL_RIGHT = 578;
const CENTER = (WALL_LEFT + WALL_RIGHT) / 2;
const START_HEIGHT = 700;

const GRAVITY = 2600;
/** How far it rolls per radian. */
const ROLL_RADIUS = 100;
const MAX_CHIPS = 40;

type FallingChip = { el: SVGSVGElement; x: number; y: number; vx: number; vy: number; angle: number; spin: number };

const doughTransform = (x: number, y: number, squish: number, angle: number) =>
  `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(1 + squish).toFixed(4)} ${(1 - squish).toFixed(4)}) rotate(${angle.toFixed(2)})`;

export function RollingDough({ label }: { label: string }) {
  const dough = useRef<SVGGElement>(null);
  const outline = useRef<SVGPathElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const rain = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const g = dough.current!;
    const path = outline.current!;
    const layer = rain.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const length = path.getTotalLength();
    const points = Array.from({ length: 90 }, (_, i) => path.getPointAtLength((length * i) / 90));

    // x: distance from the middle, h: height above the floor, squish: wider (+) or narrower (-)
    const s = { x: 0, vx: 0, h: 0, vh: 0, squish: 0, vSquish: 0 };
    // How far each 4 leans after being bumped, in degrees
    const lean = { left: 0, vLeft: 0, right: 0, vRight: 0 };
    let chips: FallingChip[] = [];
    let frame = 0;
    let last = 0;

    /** How far the turned and squished scoop reaches from its middle. */
    const reach = () => {
      const a = s.x / ROLL_RADIUS;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      let minX = 0;
      let maxX = 0;
      let maxY = 0;
      for (const p of points) {
        const px = (p.x * cos - p.y * sin) * (1 + s.squish);
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, (p.x * sin + p.y * cos) * (1 - s.squish));
      }
      return { minX, maxX, maxY };
    };

    const step = (dt: number) => {
      const grounded = s.h <= 0 && s.vh <= 0;
      if (grounded) {
        s.vx += (-13 * s.x - 1.2 * s.vx) * dt;
      } else {
        s.vh -= GRAVITY * dt;
        s.h += s.vh * dt;
        if (s.h <= 0) {
          s.h = 0;
          s.vSquish += Math.min(-s.vh * 0.0032, 4.2);
          s.vh = s.vh < -260 ? -s.vh * 0.3 : 0;
        }
      }
      s.x += s.vx * dt;

      s.vSquish += (-420 * s.squish - 11 * s.vSquish) * dt;
      s.squish = Math.max(-0.22, Math.min(0.22, s.squish + s.vSquish * dt));

      const { minX, maxX } = reach();
      const overLeft = WALL_LEFT - (CENTER + s.x + minX);
      const overRight = CENTER + s.x + maxX - WALL_RIGHT;
      const between4s = s.h < 200;
      if (between4s && overLeft > 0 && s.vx < 0) {
        s.vSquish += s.vx * 0.012;
        lean.vLeft += s.vx * 0.22;
        s.vx *= -0.45;
      } else if (between4s && overRight > 0 && s.vx > 0) {
        s.vSquish -= s.vx * 0.012;
        lean.vRight += s.vx * 0.22;
        s.vx *= -0.45;
      }

      lean.vLeft += (-260 * lean.left - 12 * lean.vLeft) * dt;
      lean.left += lean.vLeft * dt;
      lean.vRight += (-260 * lean.right - 12 * lean.vRight) * dt;
      lean.right += lean.vRight * dt;

      for (const c of chips) {
        c.vy += 1700 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.angle += c.spin * dt;
      }
    };

    const draw = () => {
      const { maxY } = reach();
      g.setAttribute(
        "transform",
        doughTransform(CENTER + s.x, FLOOR - s.h - maxY, s.squish, (s.x / ROLL_RADIUS) * (180 / Math.PI)),
      );
      const near = 1 / (1 + s.h / 90);
      shadow.current?.setAttribute("cx", String(CENTER + s.x));
      shadow.current?.setAttribute("rx", (96 * (0.5 + near / 2) * (1 + s.squish)).toFixed(1));
      shadow.current?.setAttribute("opacity", (0.16 * near).toFixed(3));
      // Each 4 leans away from the scoop, around its outer foot
      left.current?.setAttribute("transform", `rotate(${lean.left.toFixed(2)} 124 ${FLOOR})`);
      right.current?.setAttribute("transform", `rotate(${lean.right.toFixed(2)} 748 ${FLOOR})`);
      for (const c of chips) c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${c.angle}deg)`;
    };

    const atRest = () =>
      !chips.length &&
      s.h === 0 &&
      Math.abs(s.x) + Math.abs(s.vx) < 0.4 &&
      Math.abs(s.squish) + Math.abs(s.vSquish) < 0.004 &&
      Math.abs(lean.left) + Math.abs(lean.vLeft) + Math.abs(lean.right) + Math.abs(lean.vRight) < 0.05;

    const tick = (now: number) => {
      // Fixed small steps, so it moves the same on every screen; a hidden tab doesn't have to catch up
      const elapsed = Math.min((now - last) / 1000, 0.05);
      last = now;
      const steps = Math.max(1, Math.round(elapsed * 240));
      for (let i = 0; i < steps; i++) step(elapsed / steps);
      chips = chips.filter((c) => {
        if (c.y < window.innerHeight + 60) return true;
        c.el.remove();
        return false;
      });
      draw();
      frame = atRest() ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onEnter = (e: PointerEvent) => {
      if (still || e.pointerType !== "mouse" || s.h > 0) return;
      const box = g.getBoundingClientRect();
      const fromLeft = e.clientX < box.left + box.width / 2;
      s.vh = 430;
      s.vSquish -= 1.6;
      s.vx += fromLeft ? 70 : -70;
      wake();
    };

    const dropChip = (clientX: number, clientY: number) => {
      if (still || chips.length >= MAX_CHIPS) return;
      const scale = path.getScreenCTM()?.a ?? 1;
      const size = Math.max(16, 44 * Math.abs(scale));
      const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      el.setAttribute("viewBox", "-22 -22 44 44");
      el.setAttribute("class", "dough-chip-falling");
      el.style.width = el.style.height = `${size}px`;
      el.style.left = el.style.top = `${-size / 2}px`;
      const chip = document.createElementNS("http://www.w3.org/2000/svg", "path");
      chip.setAttribute("d", CHIPS[0]);
      chip.setAttribute("transform", CHIP_CENTER);
      el.appendChild(chip);
      layer.appendChild(el);
      chips.push({
        el,
        x: clientX,
        y: clientY,
        vx: (Math.random() - 0.5) * 220,
        vy: -320 - Math.random() * 160,
        angle: Math.random() * 360,
        spin: (Math.random() - 0.5) * 700,
      });
      s.vSquish += 2.6;
      wake();
    };
    const middle = () => {
      const box = g.getBoundingClientRect();
      return [box.left + box.width / 2, box.top + box.height / 2] as const;
    };
    const onClick = (e: MouseEvent) => {
      // Screen readers click without a place on the screen
      if (e.detail === 0) dropChip(...middle());
      else dropChip(e.clientX, e.clientY);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      dropChip(...middle());
    };

    g.addEventListener("pointerenter", onEnter);
    g.addEventListener("click", onClick);
    g.addEventListener("keydown", onKey);

    if (still) draw();
    else {
      s.h = START_HEIGHT;
      // Comes in from the left, so it lands near the middle and keeps rolling to the right
      s.x = -200;
      s.vx = 235;
      wake();
    }

    return () => {
      cancelAnimationFrame(frame);
      g.removeEventListener("pointerenter", onEnter);
      g.removeEventListener("click", onClick);
      g.removeEventListener("keydown", onKey);
      chips.forEach((c) => c.el.remove());
    };
  }, []);

  return (
    <>
      <svg viewBox={`0 0 ${WIDTH} ${FLOOR + 14}`} className="dough-404 w-full max-w-[620px] overflow-visible">
        <ellipse ref={shadow} cx={CENTER} cy={FLOOR + 3} rx={96} ry={7} opacity={0} aria-hidden />
        <g ref={left} aria-hidden>
          <path d={FOUR} transform={`translate(10 ${FLOOR - 250})`} className="dough-digit" />
        </g>
        <g ref={right} aria-hidden>
          <path d={FOUR} transform={`translate(586 ${FLOOR - 250})`} className="dough-digit" />
        </g>
        <g
          ref={dough}
          role="button"
          tabIndex={0}
          aria-label={label}
          className="dough-scoop"
          transform={doughTransform(CENTER, FLOOR - START_HEIGHT - 94, 0, 0)}
        >
          <path ref={outline} d={DOUGH} />
          {CHIPS.map((d) => (
            <path key={d} d={d} className="dough-chip" />
          ))}
        </g>
      </svg>
      <div ref={rain} className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden />
    </>
  );
}
