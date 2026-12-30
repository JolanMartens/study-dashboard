import { useId } from "react";

/** A wavy line of steam around x, starting `shift` higher. It repeats every 8 units, so sliding it up by 8 loops without a jump. */
const wisp = (x: number, shift: number) => `M${x} ${20 - shift}q1.7-2 0-4${"t0-4".repeat(8)}`;

/** The cup on the break clock (Lucide's coffee cup). It stands still while soft steam curls up from it. */
export function SteamCup({ size, className = "" }: { size: number; className?: string }) {
  const id = useId();
  return (
    <svg
      width={size}
      height={(size * 28) / 24}
      viewBox="0 -6 24 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <defs>
        {/* Steam fades in above the rim and thins out at the top. */}
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="6.5" x2="0" y2="-6">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="-6" width="24" height="12.5">
          <rect x="0" y="-6" width="24" height="12.5" fill={`url(#${id}g)`} stroke="none" />
        </mask>
      </defs>
      <g mask={`url(#${id}m)`} strokeWidth={1.6}>
        <path className="cup-steam" d={wisp(5.6, 0)} />
        <path className="cup-steam cup-steam-2" d={wisp(10, 3)} />
        <path className="cup-steam cup-steam-3" d={wisp(14.4, 5.5)} />
      </g>
      <path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" />
    </svg>
  );
}
