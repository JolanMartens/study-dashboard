"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronDown, Loader2, Pause, Play, Radio, Shuffle, Volume1, Volume2, VolumeX } from "lucide-react";
import {
  SERVER_LOFI,
  getLofi,
  nextLofi,
  pauseLofi,
  playLofi,
  playLofiStation,
  setLofiVolume,
  subscribeLofi,
} from "@/lib/lofi";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";

export function useLofi() {
  return useSyncExternalStore(subscribeLofi, getLofi, () => SERVER_LOFI);
}

/** Live lofi radio: play, skip to another station, pick one, set the volume. */
export function LofiWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["lofi"];
  const { playing, loading, error, volume, stations, stationId } = useLofi();
  const [open, setOpen] = useState(false);
  const station = stations.find((s) => s.id === stationId);
  const VolIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{cfg.title || t("Lofi radio")}</h3>
        {playing && !loading && (
          <span className="flex items-center gap-1 rounded-full bg-hover px-2 py-0.5 text-[11px] font-medium text-accent">
            <span className="h-1.5 animate-pulse w-1.5 rounded-full bg-accent" aria-hidden />
            {t("Live")}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg"
          onClick={() => (playing ? pauseLofi() : playLofi())}
          aria-label={playing ? t("Pause lofi radio") : t("Play lofi radio")}
        >
          {loading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : playing ? (
            <Pause size={18} />
          ) : (
            <Play size={18} className="ml-0.5" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-sm">
            {station?.favicon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={station.favicon}
                alt=""
                className="h-4 w-4 shrink-0 rounded-sm object-cover"
                referrerPolicy="no-referrer"
                onError={(e) => (e.currentTarget.style.display = "none")}
              />
            ) : (
              <Radio size={14} className="shrink-0 text-muted" aria-hidden />
            )}
            <span className="truncate">{station?.name ?? t("Live lofi beats")}</span>
          </div>
          <div className="truncate text-xs text-muted">
            {error ??
              (loading ? t("Tuning in…") : playing ? t("Streaming live") : t("Press play for a random station"))}
          </div>
        </div>
        <button
          className="btn shrink-0 px-2"
          onClick={nextLofi}
          title={t("Another station")}
          aria-label={t("Another station")}
        >
          <Shuffle size={14} />
        </button>
      </div>

      <label className="mt-3 flex items-center gap-2">
        <VolIcon size={16} className="shrink-0 text-muted" aria-hidden />
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setLofiVolume(Number(e.target.value))}
          className="min-w-0 flex-1 accent-[var(--accent)]"
          aria-label={t("Lofi volume")}
        />
      </label>

      <button
        className="mt-2 flex w-full items-center gap-1 text-xs text-muted hover:text-text"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <ChevronDown size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        {t("Stations ({length})", { length: stations.length })}
      </button>
      {open && (
        <ul className="mt-1 max-h-48 overflow-y-auto">
          {stations.map((s) => (
            <li key={s.id}>
              <button
                className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-hover ${
                  s.id === stationId ? "font-semibold text-accent" : ""
                }`}
                onClick={() => playLofiStation(s.id)}
              >
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                {s.country && <span className="shrink-0 text-muted">{s.country}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
