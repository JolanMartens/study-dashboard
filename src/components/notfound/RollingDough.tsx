"use client";

import { useEffect, useRef } from "react";

/*
 * The 404 with the cookie-dough scoop as its 0. The scoop drops in, rolls between the two 4s, squishes against them
 * and settles. Hovering makes it hop; clicking it (or Enter) drops a chocolate chip off the bottom of the screen, and
 * every few clicks someone takes a bite. After the last bite a fresh scoop drops in. You can also drag it and throw it
 * at the 4s; thrown past them it falls off the page, and a fresh one comes too.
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

/** The outline of the 4 (without the hole), for bumping into it. */
const FOUR_OUTLINE = [
  [106, 0],
  [152, 0],
  [152, 162],
  [188, 162],
  [188, 196],
  [152, 196],
  [152, 250],
  [116, 250],
  [116, 196],
  [0, 196],
  [0, 164],
] as const;
/** Half the line around the 4, which rounds its corners. */
const FOUR_EDGE = 5;

const WIDTH = 780;
const FLOOR = 262;
const LEFT_4 = 10;
const RIGHT_4 = 586;
/** The scoop only has a floor between the 4s. */
const LANE_LEFT = LEFT_4 + 188;
const LANE_RIGHT = RIGHT_4;
const CENTER = 393;
const START_Y = -530;

const GRAVITY = 2600;
/** How far it rolls per radian. */
const ROLL_RADIUS = 100;
const MAX_SPEED = 2400;
const MAX_FALLING = 70;
/** Moving the pointer this many pixels turns a click into a drag. */
const DRAG_START = 6;

const CLICKS_PER_BITE = 3;
type Circle = { x: number; y: number; r: number };
/** Each bite is one big circle with small ones along its inner edge, like teeth marks. */
const BITES: Circle[][] = [
  { x: 92, y: -66, r: 50 },
  { x: -112, y: -18, r: 52 },
  { x: -16, y: -108, r: 58 },
  { x: 106, y: 26, r: 58 },
].map((bite) => {
  const inward = Math.atan2(-bite.y, -bite.x);
  const teeth = [-1.1, -0.55, 0, 0.55, 1.1].map((turn) => ({
    x: bite.x + Math.cos(inward + turn) * bite.r * 0.84,
    y: bite.y + Math.sin(inward + turn) * bite.r * 0.84,
    r: bite.r * 0.3,
  }));
  return [bite, ...teeth];
});

const SVG = "http://www.w3.org/2000/svg";
const CRUMB = "M-14 -6C-10 -16 6 -17 13 -8C19 0 13 13 3 14C-9 16 -19 6 -14 -6Z";

type Point = { x: number; y: number };
type Falling = Point & { el: SVGSVGElement; vx: number; vy: number; angle: number; spin: number };

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** The point on a 4 closest to (x, y). */
function closestOnFour(left: number, x: number, y: number): Point {
  let best = { x: 0, y: 0 };
  let bestDistance = Infinity;
  FOUR_OUTLINE.forEach(([ax, ay], i) => {
    const [bx, by] = FOUR_OUTLINE[(i + 1) % FOUR_OUTLINE.length];
    const px = x - left - ax;
    const py = y - (FLOOR - 250) - ay;
    const dx = bx - ax;
    const dy = by - ay;
    const along = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
    const distance = Math.hypot(px - dx * along, py - dy * along);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: left + ax + dx * along, y: FLOOR - 250 + ay + dy * along };
    }
  });
  return best;
}

const doughTransform = (x: number, y: number, squish: number, angle: number) =>
  `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(1 + squish).toFixed(4)} ${(1 - squish).toFixed(4)}) rotate(${angle.toFixed(2)})`;

export function RollingDough({ label }: { label: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const dough = useRef<SVGGElement>(null);
  const outline = useRef<SVGPathElement>(null);
  const bitten = useRef<SVGGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const rain = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = svg.current!;
    const g = dough.current!;
    const path = outline.current!;
    const holes = bitten.current!;
    const layer = rain.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const length = path.getTotalLength();
    const whole: Point[] = Array.from({ length: 90 }, (_, i) => path.getPointAtLength((length * i) / 90));
    /** The edge of what's left of the scoop. */
    let points = whole;

    // x, y: the middle of the scoop. squish: wider (+) or narrower (-). turn: rotation on top of the rolling.
    const s = { x: CENTER, y: 0, vx: 0, vy: 0, squish: 0, vSquish: 0, turn: 0, grounded: true, airTime: 0 };
    // How far each 4 leans after being bumped, in degrees
    const leanLeft = { angle: 0, speed: 0 };
    const leanRight = { angle: 0, speed: 0 };
    let falling: Falling[] = [];
    let clicks = 0;
    let bites = 0;
    /** Seconds until a fresh scoop drops in, while there is none. */
    let freshIn = 0;
    /** Where the pointer holds the scoop, and where it is pulling it to. */
    let drag: { id: number; startX: number; startY: number; moved: boolean; grab: Point; to: Point } | null = null;
    let justDragged = false;
    let frame = 0;
    let last = 0;

    const angle = () => (s.x - CENTER) / ROLL_RADIUS + s.turn;

    /** How far the turned and squished scoop reaches from its middle in a direction. */
    const reach = (dx: number, dy: number) => {
      const cos = Math.cos(angle());
      const sin = Math.sin(angle());
      const wide = 1 + s.squish;
      const high = 1 - s.squish;
      let far = 0;
      for (const p of points)
        far = Math.max(far, (p.x * cos - p.y * sin) * wide * dx + (p.x * sin + p.y * cos) * high * dy);
      return far;
    };

    const toDrawing = (clientX: number, clientY: number): Point => {
      const at = new DOMPoint(clientX, clientY).matrixTransform(root.getScreenCTM()!.inverse());
      return { x: at.x, y: at.y };
    };

    const setBites = (count: number) => {
      bites = count;
      const circles = BITES.slice(0, count).flat();
      holes.replaceChildren(
        ...circles.map((c) => {
          const el = document.createElementNS(SVG, "circle");
          el.setAttribute("cx", String(c.x));
          el.setAttribute("cy", String(c.y));
          el.setAttribute("r", String(c.r));
          return el;
        }),
      );
      // The edge is now the old edge plus the edges of the bites, without the parts that were eaten
      const edges = circles.flatMap((c) =>
        Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return new DOMPoint(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r);
        }).filter((p) => path.isPointInFill(p)),
      );
      points = [...whole, ...edges].filter((p) => circles.every((c) => Math.hypot(p.x - c.x, p.y - c.y) > c.r - 0.5));
    };

    const dropFresh = () => {
      setBites(0);
      clicks = 0;
      freshIn = 0;
      // Comes in from the left, so it lands near the middle and keeps rolling to the right
      Object.assign(s, { x: CENTER - 200, y: START_Y, vx: 235, vy: 0, squish: 0, vSquish: 0, turn: 0 });
      s.grounded = false;
      s.airTime = 0;
      g.style.visibility = "";
    };
    const removeScoop = (seconds: number) => {
      freshIn = seconds;
      drag = null;
      g.classList.remove("dough-held");
      g.style.visibility = "hidden";
    };

    const bump = (fourLeft: number, lean: typeof leanLeft) => {
      const near = closestOnFour(fourLeft, s.x, s.y);
      const distance = Math.hypot(s.x - near.x, s.y - near.y) || 1;
      if (distance > 160) return;
      // Direction from the 4 to the scoop. On the floor it can only be pushed sideways.
      let nx = (s.x - near.x) / distance;
      let ny = (s.y - near.y) / distance;
      const overlap = reach(-nx, -ny) + FOUR_EDGE - distance;
      if (overlap <= 0) return;
      if (s.grounded) {
        nx = Math.sign(nx);
        ny = 0;
      }
      s.x += nx * overlap;
      s.y += ny * overlap;
      const speed = s.vx * nx + s.vy * ny;
      if (speed < 0) {
        s.vx -= 1.45 * speed * nx;
        s.vy -= 1.45 * speed * ny;
        // Narrower against the side of a 4, flatter on top of it
        s.vSquish = clamp(s.vSquish + speed * 0.012 * (Math.abs(nx) - Math.abs(ny)), 5);
        lean.speed = clamp(lean.speed + speed * nx * 0.22, 190);
      }
      // Never stay balanced on top of a 4
      if (ny < -0.8) s.vx += s.x < CENTER ? 6 : -6;
    };

    const settleLean = (lean: typeof leanLeft, dt: number) => {
      lean.speed += (-260 * lean.angle - 12 * lean.speed) * dt;
      lean.angle += lean.speed * dt;
    };

    const moveScoop = (dt: number) => {
      const held = drag?.moved ? drag : null;
      if (held) {
        s.grounded = false;
        s.airTime = 0;
        s.vx += (1100 * (held.to.x - s.x) - 60 * s.vx) * dt;
        s.vy += (1100 * (held.to.y - s.y) - 60 * s.vy) * dt;
      } else if (s.grounded) {
        s.vx += (-13 * (s.x - CENTER) - 1.2 * s.vx) * dt;
      } else {
        s.vy += GRAVITY * dt;
        s.airTime += dt;
      }
      s.vx = clamp(s.vx, MAX_SPEED);
      s.vy = clamp(s.vy, MAX_SPEED);
      s.x += s.vx * dt;
      if (!s.grounded) s.y += s.vy * dt;

      // Turn back upright by the shortest way: on the floor at the middle, or hanging from the pointer
      if (held || s.grounded) {
        const upright = held ? clamp(s.vx * 0.0004, 0.5) - (s.x - CENTER) / ROLL_RADIUS : 0;
        const off = s.turn - upright;
        const rest = off - Math.round(off / (Math.PI * 2)) * Math.PI * 2;
        s.turn = upright + rest * Math.exp(-(held ? 9 : 4) * dt);
      }

      s.vSquish += (-420 * s.squish - 11 * s.vSquish) * dt;
      s.squish = clamp(s.squish + s.vSquish * dt, 0.22);

      bump(LEFT_4, leanLeft);
      bump(RIGHT_4, leanRight);

      const floor = FLOOR - reach(0, 1);
      if (s.grounded) s.y = floor;
      else if (s.x > LANE_LEFT && s.x < LANE_RIGHT && s.y >= floor) {
        s.y = floor;
        if (s.vy > 0) {
          if (!held) s.vSquish += Math.min(s.vy * 0.0032, 4.2);
          if (s.vy > 260 && !held) s.vy *= -0.3;
          else {
            s.vy = 0;
            s.grounded = !held;
          }
        }
      }
      if (s.grounded) s.airTime = 0;

      // Thrown past the 4s: it falls off the page
      if (!held && !s.grounded) {
        const corner = toDrawing(0, window.innerHeight);
        const far = toDrawing(window.innerWidth, 0).x;
        if (s.y > corner.y + 140 || s.x < corner.x - 160 || s.x > far + 160 || s.airTime > 6) removeScoop(0.5);
      }
    };

    const step = (dt: number) => {
      if (freshIn > 0) {
        freshIn -= dt;
        if (freshIn <= 0) dropFresh();
      } else moveScoop(dt);
      settleLean(leanLeft, dt);
      settleLean(leanRight, dt);
      for (const c of falling) {
        c.vy += 1700 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.angle += c.spin * dt;
      }
    };

    const draw = () => {
      g.setAttribute("transform", doughTransform(s.x, s.y, s.squish, angle() * (180 / Math.PI)));
      const height = Math.max(0, FLOOR - s.y - reach(0, 1));
      const near = 1 / (1 + height / 90);
      const overFloor = freshIn <= 0 && s.x > LANE_LEFT - 30 && s.x < LANE_RIGHT + 30;
      const half = (reach(1, 0) + reach(-1, 0)) / 2;
      shadow.current?.setAttribute("cx", String(s.x + (reach(1, 0) - reach(-1, 0)) / 2));
      shadow.current?.setAttribute("rx", (half * 0.82 * (0.5 + near / 2)).toFixed(1));
      shadow.current?.setAttribute("opacity", overFloor ? (0.16 * near).toFixed(3) : "0");
      // Each 4 leans around its foot
      left.current?.setAttribute("transform", `rotate(${leanLeft.angle.toFixed(2)} ${LEFT_4 + 134} ${FLOOR})`);
      right.current?.setAttribute("transform", `rotate(${leanRight.angle.toFixed(2)} ${RIGHT_4 + 134} ${FLOOR})`);
      for (const c of falling) c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${c.angle}deg)`;
    };

    const atRest = () =>
      !falling.length &&
      !drag &&
      freshIn <= 0 &&
      s.grounded &&
      Math.abs(s.x - CENTER) + Math.abs(s.vx) < 0.4 &&
      Math.abs(Math.sin(s.turn / 2)) < 0.002 &&
      Math.abs(s.squish) + Math.abs(s.vSquish) < 0.004 &&
      [leanLeft, leanRight].every((l) => Math.abs(l.angle) + Math.abs(l.speed) < 0.05);

    const tick = (now: number) => {
      // Fixed small steps, so it moves the same on every screen; a hidden tab doesn't have to catch up
      const elapsed = Math.min((now - last) / 1000, 0.05);
      last = now;
      const steps = Math.max(1, Math.round(elapsed * 240));
      for (let i = 0; i < steps; i++) step(elapsed / steps);
      falling = falling.filter((c) => {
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

    /** Let a chocolate chip or a crumb fall from a place on the screen. */
    const spawn = (kind: "chip" | "crumb", x: number, y: number) => {
      if (falling.length >= MAX_FALLING) return;
      const scale = root.getScreenCTM()?.a ?? 1;
      const size = kind === "chip" ? Math.max(16, 44 * scale) : Math.max(7, (14 + Math.random() * 20) * scale);
      const el = document.createElementNS(SVG, "svg");
      el.setAttribute("viewBox", "-22 -22 44 44");
      el.setAttribute("class", kind === "chip" ? "dough-falling dough-chip-falling" : "dough-falling dough-crumb");
      el.style.width = el.style.height = `${size}px`;
      el.style.left = el.style.top = `${-size / 2}px`;
      const shape = document.createElementNS(SVG, "path");
      shape.setAttribute("d", kind === "chip" ? CHIPS[0] : CRUMB);
      if (kind === "chip") shape.setAttribute("transform", CHIP_CENTER);
      el.appendChild(shape);
      layer.appendChild(el);
      falling.push({
        el,
        x,
        y,
        vx: (Math.random() - 0.5) * (kind === "chip" ? 220 : 420),
        vy: -(kind === "chip" ? 320 : 180) - Math.random() * 220,
        angle: Math.random() * 360,
        spin: (Math.random() - 0.5) * 700,
      });
    };

    /** Crumbs from a round area of the scoop. */
    const crumble = (area: Circle, count: number) => {
      const toScreen = path.getScreenCTM()!;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = area.r * Math.sqrt(Math.random());
        const at = new DOMPoint(area.x + Math.cos(a) * r, area.y + Math.sin(a) * r).matrixTransform(toScreen);
        spawn("crumb", at.x, at.y);
      }
    };

    const poke = (clientX: number, clientY: number) => {
      if (still || freshIn > 0) return;
      spawn("chip", clientX, clientY);
      s.vSquish = clamp(s.vSquish + 2.6, 5);
      clicks++;
      if (clicks % CLICKS_PER_BITE === 0) {
        if (bites < BITES.length) {
          const [bite] = BITES[bites];
          crumble({ x: bite.x * 0.8, y: bite.y * 0.8, r: bite.r * 0.6 }, 7);
          setBites(bites + 1);
        } else {
          crumble({ x: 0, y: 20, r: 70 }, 24);
          removeScoop(0.9);
        }
      }
      wake();
    };
    const middle = () => {
      const box = g.getBoundingClientRect();
      return [box.left + box.width / 2, box.top + box.height / 2] as const;
    };

    const onEnter = (e: PointerEvent) => {
      if (still || e.pointerType !== "mouse" || e.buttons || !s.grounded || drag) return;
      const box = g.getBoundingClientRect();
      const fromLeft = e.clientX < box.left + box.width / 2;
      s.grounded = false;
      s.vy = -430;
      s.vSquish -= 1.6;
      s.vx += fromLeft ? 70 : -70;
      wake();
    };
    const onDown = (e: PointerEvent) => {
      justDragged = false;
      if (still || drag || e.button !== 0 || freshIn > 0) return;
      const at = toDrawing(e.clientX, e.clientY);
      const grab = { x: at.x - s.x, y: at.y - s.y };
      drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, grab, to: { x: s.x, y: s.y } };
      g.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const at = toDrawing(e.clientX, e.clientY);
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_START) return;
        // It may have rolled on since the pointer went down
        drag.grab = { x: clamp(at.x - s.x, 90), y: clamp(at.y - s.y, 90) };
        drag.moved = true;
        g.classList.add("dough-held");
      }
      drag.to = { x: at.x - drag.grab.x, y: at.y - drag.grab.y };
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      justDragged = drag.moved;
      drag = null;
      g.classList.remove("dough-held");
      wake();
    };
    const onClick = (e: MouseEvent) => {
      if (justDragged) justDragged = false;
      // Screen readers click without a place on the screen
      else if (e.detail === 0) poke(...middle());
      else poke(e.clientX, e.clientY);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      poke(...middle());
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    g.addEventListener("pointerenter", onEnter, { signal });
    g.addEventListener("pointerdown", onDown, { signal });
    g.addEventListener("pointermove", onMove, { signal });
    g.addEventListener("pointerup", onUp, { signal });
    g.addEventListener("pointercancel", onUp, { signal });
    // Dragging the scoop on a phone shouldn't scroll the page. touch-action does nothing on parts of an SVG.
    g.addEventListener("touchmove", (e) => e.preventDefault(), { signal, passive: false });
    g.addEventListener("click", onClick, { signal });
    g.addEventListener("keydown", onKey, { signal });

    if (still) {
      s.y = FLOOR - reach(0, 1);
      draw();
    } else {
      dropFresh();
      wake();
    }

    return () => {
      cancelAnimationFrame(frame);
      listeners.abort();
      falling.forEach((c) => c.el.remove());
    };
  }, []);

  return (
    <>
      <svg ref={svg} viewBox={`0 0 ${WIDTH} ${FLOOR + 14}`} className="dough-404 w-full max-w-[620px] overflow-visible">
        <mask id="dough-bites" maskUnits="userSpaceOnUse" x={-160} y={-160} width={320} height={320}>
          <rect x={-160} y={-160} width={320} height={320} fill="#fff" />
          <g ref={bitten} fill="#000" />
        </mask>
        <ellipse ref={shadow} cx={CENTER} cy={FLOOR + 3} rx={96} ry={7} opacity={0} aria-hidden />
        <g ref={left} aria-hidden>
          <path d={FOUR} transform={`translate(${LEFT_4} ${FLOOR - 250})`} className="dough-digit" />
        </g>
        <g ref={right} aria-hidden>
          <path d={FOUR} transform={`translate(${RIGHT_4} ${FLOOR - 250})`} className="dough-digit" />
        </g>
        <g
          ref={dough}
          role="button"
          tabIndex={0}
          aria-label={label}
          className="dough-scoop"
          transform={doughTransform(CENTER, START_Y, 0, 0)}
        >
          <g mask="url(#dough-bites)">
            <path ref={outline} d={DOUGH} className="dough-body" />
            {CHIPS.map((d) => (
              <path key={d} d={d} className="dough-chip" />
            ))}
          </g>
        </g>
      </svg>
      <div ref={rain} className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden />
    </>
  );
}
