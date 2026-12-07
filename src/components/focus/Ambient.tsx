"use client";

import { useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";
import {
  SERVER_AMBIENT,
  SOUNDS,
  getAmbient,
  setAmbientPlaying,
  setAmbientVolume,
  subscribeAmbient,
} from "@/lib/ambient";
import type { Widget, WidgetConfigs } from "@/lib/types";

export function useAmbient() {
  return useSyncExternalStore(subscribeAmbient, getAmbient, () => SERVER_AMBIENT);
}

/** Play button plus one volume slider per sound. Mix as many as you like. */
export function AmbientMixer({ compact = false }: { compact?: boolean }) {
  const { playing, volumes } = useAmbient();
  return (
    <div>
      <button
        className={`btn mb-3 w-full justify-center ${playing ? "" : "btn-primary"}`}
        onClick={() => setAmbientPlaying(!playing)}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
        {playing ? "Pause sounds" : "Play sounds"}
      </button>
      <div className={compact ? "grid grid-cols-2 gap-x-4 gap-y-2" : "flex flex-col gap-2"}>
        {SOUNDS.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-sm">
            <span className="w-5 text-center" aria-hidden>
              {s.emoji}
            </span>
            <span className={`w-24 shrink-0 truncate ${volumes[s.id] > 0 ? "" : "text-muted"}`}>{s.label}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volumes[s.id]}
              onChange={(e) => setAmbientVolume(s.id, Number(e.target.value))}
              className="min-w-0 flex-1 accent-[var(--accent)]"
              aria-label={`${s.label} volume`}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function AmbientWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["ambient"];
  return (
    <div className="card p-4">
      <h3 className="mb-3 text-sm font-semibold">{cfg.title || "Focus sounds"}</h3>
      <AmbientMixer />
    </div>
  );
}
