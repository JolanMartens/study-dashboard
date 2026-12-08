"use client";

/**
 * The little bunny for the "Bunny" progress style.
 *
 * To use a sprite sheet instead (for example one from itch.io), put the image in /public
 * and fill in SPRITE below: one row per state, frames side by side. Leave it null to use
 * the drawn bunny.
 */
export const SPRITE: null | {
  url: string;
  /** Size of one frame in the image, in px. */
  frameW: number;
  frameH: number;
  /** How big to show it on screen, in px. */
  scale?: number;
  /** Row in the sheet and frame count for each state. */
  rows: Record<BunnyState, { row: number; frames: number; fps?: number }>;
} = null;

export type BunnyState = "idle" | "pull" | "hop";
export type AnimalKind = "bunny" | "dachshund" | "piggy";
export const ANIMALS: { id: AnimalKind; label: string }[] = [
  { id: "bunny", label: "Bunny" },
  { id: "dachshund", label: "Dachshund" },
  { id: "piggy", label: "Piggy" },
];

/** The animal for the "Animal" progress style. All face right and share the same animations. */
export function Animal({ kind, state }: { kind: AnimalKind; state: BunnyState }) {
  if (kind === "dachshund") return <Dachshund state={state} />;
  if (kind === "piggy") return <Piggy state={state} />;
  return <Bunny state={state} />;
}

/** A long, low sausage dog with floppy ears and a wagging tail. */
function Dachshund({ state }: { state: BunnyState }) {
  return (
    <svg
      width="30"
      height="22"
      viewBox="0 0 30 22"
      className={`block overflow-visible dp-bunny dp-dog dp-bunny-${state}`}
      aria-hidden
    >
      <ellipse cx="14" cy="21" rx="11" ry="1.3" fill="#000" opacity="0.12" />
      <g className="dp-bunny-body" stroke="#7a4424" strokeWidth="0.6">
        <path
          className="dp-tail"
          d="M4 13 Q1 11.5 0.5 8.5"
          stroke="#a45f33"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
        />
        {/* back legs */}
        <g className="dp-bunny-leg">
          <rect x="4.6" y="15.5" width="2.4" height="4.6" rx="1.1" fill="#8d5029" />
          <rect x="7.6" y="15.5" width="2.4" height="4.6" rx="1.1" fill="#a45f33" />
        </g>
        {/* long body */}
        <ellipse cx="13" cy="14" rx="10" ry="3.9" fill="#b56c3c" />
        <ellipse cx="13" cy="16" rx="7.5" ry="1.6" fill="#cf8a57" stroke="none" />
        {/* front legs */}
        <g className="dp-bunny-paw">
          <rect x="17.2" y="15.5" width="2.4" height="4.6" rx="1.1" fill="#8d5029" />
          <rect x="20" y="15.5" width="2.4" height="4.6" rx="1.1" fill="#a45f33" />
        </g>
        {/* neck and head */}
        <ellipse cx="21.6" cy="12" rx="3" ry="3.4" fill="#b56c3c" />
        <circle cx="24.6" cy="9.6" r="3.6" fill="#b56c3c" />
        <ellipse cx="27.9" cy="10.9" rx="2.5" ry="1.6" fill="#c47d4b" />
        <circle cx="30.2" cy="10.6" r="0.8" fill="#2e2a2a" stroke="none" />
        <circle cx="25.6" cy="8.7" r="0.75" fill="#2e2a2a" stroke="none" />
        {/* floppy ear */}
        <ellipse
          className="dp-bunny-ears"
          cx="23"
          cy="10.8"
          rx="1.7"
          ry="3.1"
          fill="#7a4424"
          transform="rotate(12 23 10.8)"
        />
      </g>
    </svg>
  );
}

/** A round pink piggy with a snout and a curly tail. */
function Piggy({ state }: { state: BunnyState }) {
  return (
    <svg
      width="26"
      height="22"
      viewBox="0 0 26 22"
      className={`block overflow-visible dp-bunny dp-bunny-${state}`}
      aria-hidden
    >
      <ellipse cx="12" cy="21" rx="8.5" ry="1.3" fill="#000" opacity="0.12" />
      <g className="dp-bunny-body" stroke="#de8fa1" strokeWidth="0.6">
        <path
          className="dp-tail"
          d="M3.4 12.4 q-2.2 -0.6 -1.6 -2.4 q0.9 -1.2 1.6 0 q0.4 1.3 -1.4 1.8"
          stroke="#e48ea3"
          strokeWidth="1"
          fill="none"
          strokeLinecap="round"
        />
        <g className="dp-bunny-leg">
          <rect x="5.4" y="16" width="2.6" height="4.4" rx="1.1" fill="#ec9eb0" />
          <rect x="8.6" y="16" width="2.6" height="4.4" rx="1.1" fill="#f2adbd" />
        </g>
        <ellipse cx="11" cy="13.4" rx="8" ry="5.6" fill="#f7bccb" />
        <g className="dp-bunny-paw">
          <rect x="13.2" y="16" width="2.6" height="4.4" rx="1.1" fill="#ec9eb0" />
          <rect x="16" y="16" width="2.6" height="4.4" rx="1.1" fill="#f2adbd" />
        </g>
        <circle cx="18.6" cy="10.8" r="4.4" fill="#f7bccb" />
        <g className="dp-bunny-ears">
          <path d="M15.4 7.9 L15.6 4.1 L18.2 6.6 Z" fill="#f2a6b8" strokeLinejoin="round" />
          <path d="M18.8 6.5 L21 3.8 L21.3 7.6 Z" fill="#f2a6b8" strokeLinejoin="round" />
        </g>
        <circle cx="19.8" cy="9.7" r="0.75" fill="#3a3a44" stroke="none" />
        <ellipse cx="22.7" cy="11.9" rx="1.9" ry="1.7" fill="#f193a8" />
        <ellipse cx="22.2" cy="11.9" rx="0.35" ry="0.55" fill="#b8566d" stroke="none" />
        <ellipse cx="23.3" cy="11.9" rx="0.35" ry="0.55" fill="#b8566d" stroke="none" />
      </g>
    </svg>
  );
}

export function Bunny({ state }: { state: BunnyState }) {
  if (SPRITE) return <SpriteBunny state={state} />;
  return (
    <svg
      width="26"
      height="22"
      viewBox="0 0 26 22"
      className={`block overflow-visible dp-bunny dp-bunny-${state}`}
      aria-hidden
    >
      <ellipse cx="12" cy="21" rx="8" ry="1.3" fill="#000" opacity="0.12" />
      <g className="dp-bunny-body" stroke="#cbbfae" strokeWidth="0.6">
        {/* back leg */}
        <ellipse className="dp-bunny-leg" cx="7" cy="18" rx="4" ry="2.2" fill="#e9e1d6" />
        {/* body */}
        <ellipse cx="10" cy="14" rx="7" ry="5.2" fill="#f4eee6" />
        {/* tail */}
        <circle cx="3.2" cy="12.5" r="2.2" fill="#ffffff" />
        {/* head */}
        <circle cx="17.5" cy="10" r="4.2" fill="#f4eee6" />
        {/* ears */}
        <g className="dp-bunny-ears">
          <ellipse cx="15.6" cy="3.6" rx="1.4" ry="4" fill="#f4eee6" transform="rotate(-12 15.6 7)" />
          <ellipse cx="15.6" cy="3.8" rx="0.6" ry="2.8" fill="#f2b8c6" transform="rotate(-12 15.6 7)" />
          <ellipse cx="18.6" cy="3.8" rx="1.4" ry="4" fill="#f4eee6" transform="rotate(8 18.6 7)" />
          <ellipse cx="18.6" cy="4" rx="0.6" ry="2.8" fill="#f2b8c6" transform="rotate(8 18.6 7)" />
        </g>
        <circle cx="19.2" cy="9.4" r="0.8" fill="#3a3a44" />
        <circle cx="21.6" cy="11" r="0.7" fill="#e889a2" />
        {/* front paw */}
        <ellipse className="dp-bunny-paw" cx="15" cy="18.6" rx="2.2" ry="1.3" fill="#e9e1d6" />
      </g>
    </svg>
  );
}

function SpriteBunny({ state }: { state: BunnyState }) {
  const s = SPRITE!;
  const r = s.rows[state];
  const scale = s.scale ?? 1;
  return (
    <div
      aria-hidden
      className="dp-sprite"
      style={
        {
          width: s.frameW * scale,
          height: s.frameH * scale,
          backgroundImage: `url(${s.url})`,
          backgroundSize: `auto ${Object.keys(s.rows).length * s.frameH * scale}px`,
          backgroundPositionY: `-${r.row * s.frameH * scale}px`,
          imageRendering: "pixelated",
          "--dp-frames": r.frames,
          "--dp-end": `-${r.frames * s.frameW * scale}px`,
          animationDuration: `${r.frames / (r.fps ?? 8)}s`,
          animationTimingFunction: `steps(${r.frames})`,
        } as React.CSSProperties
      }
    />
  );
}
