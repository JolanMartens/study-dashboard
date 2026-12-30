/**
 * What a paused timer looks like, everywhere it shows: amber, with pause bars that drop in and time that slowly
 * blinks (the .pause-* classes in globals.css).
 */
import { t } from "@/lib/i18n";

/** Inside a ring: the pause bars drop in above the time and "Paused" rises in under it. Both leave when you resume. */
export function PauseFace({ size, on, color = "var(--paused-fg)" }: { size: number; on: boolean; color?: string }) {
  const c = size / 2;
  const w = size * 0.045;
  const h = size * 0.13;
  const top = c - size * 0.27;
  return (
    <g className={on ? "pause-on" : ""} fill={color} aria-hidden>
      <g className="pause-face">
        <rect className="pause-bar" x={c - w * 1.5} y={top} width={w} height={h} rx={w / 3} />
        <rect className="pause-bar pause-bar-2" x={c + w * 0.5} y={top} width={w} height={h} rx={w / 3} />
      </g>
      <text
        className="pause-face pause-face-word"
        x={c}
        y={c + size * 0.21}
        textAnchor="middle"
        fontSize={size * 0.085}
        fontWeight="700"
      >
        {t("Paused")}
      </text>
    </g>
  );
}

/** One wave out of the ring at the moment you pause. */
export function PauseRipple({
  c,
  r,
  stroke,
  color = "var(--paused)",
}: {
  c: number;
  r: number;
  stroke: number;
  color?: string;
}) {
  return <circle className="pause-ripple" cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={stroke} />;
}

/** The small pause bars in the top bar and the phone's timer bar, where the live dot is while it runs. */
export function PauseBars({ color = "currentColor" }: { color?: string }) {
  return (
    <svg width="9" height="10" viewBox="0 0 9 10" fill={color} className="pause-pop shrink-0" aria-hidden>
      <rect className="pause-bar" width="3" height="10" rx="1" />
      <rect className="pause-bar pause-bar-2" x="6" width="3" height="10" rx="1" />
    </svg>
  );
}
