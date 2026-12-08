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
