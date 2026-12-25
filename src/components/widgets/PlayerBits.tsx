"use client";

/** Small pieces shared by the music players (corner player, themed Spotify styles, Spotify account). */

import { t } from "@/lib/i18n";

export const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Where the song is, as a bar you can click (or use the arrow keys on) to jump. */
export function ProgressBar({
  pos,
  dur,
  seek,
  className = "",
  track = "bg-black/20",
  fill = "bg-accent-fg",
  slim = false,
}: {
  pos: number;
  dur: number;
  seek: (sec: number) => void;
  className?: string;
  track?: string;
  fill?: string;
  /** Slim: a thin line without the times under it (the area you can click is taller than the line). */
  slim?: boolean;
}) {
  return (
    <div className={className}>
      <div
        className={`relative rounded-full ${slim ? "h-1 before:absolute before:inset-x-0 before:-inset-y-1.5" : "h-1.5"} ${track} ${dur ? "cursor-pointer" : ""}`}
        onClick={(e) => {
          if (!dur) return;
          const r = e.currentTarget.getBoundingClientRect();
          seek(((e.clientX - r.left) / r.width) * dur);
        }}
        role="slider"
        aria-label={t("Position")}
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(pos)}
        tabIndex={dur ? 0 : -1}
        onKeyDown={(e) => {
          if (!dur) return;
          if (e.key === "ArrowRight") seek(Math.min(dur, pos + 10));
          if (e.key === "ArrowLeft") seek(Math.max(0, pos - 10));
        }}
      >
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${fill}`}
          style={{ width: dur ? `${(pos / dur) * 100}%` : "0%" }}
        />
      </div>
      {!slim && (
        <div className="mt-0.5 flex justify-between text-[10px] tabular-nums opacity-80">
          <span>{dur ? clock(pos) : "–:––"}</span>
          <span>{dur ? clock(dur) : "–:––"}</span>
        </div>
      )}
    </div>
  );
}
