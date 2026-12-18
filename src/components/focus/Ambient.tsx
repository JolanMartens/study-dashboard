"use client";

import { useSyncExternalStore } from "react";
import { AudioLines, AudioWaveform, CloudRain, Flame, Pause, Play, Waves, Wind } from "lucide-react";
import {
  SERVER_AMBIENT,
  SOUNDS,
  getAmbient,
  setAmbientPlaying,
  setAmbientVolume,
  subscribeAmbient,
} from "@/lib/ambient";
import type { SoundId } from "@/lib/ambient";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";

const ICONS: Record<SoundId, React.ElementType> = {
  rain: CloudRain,
  ocean: Waves,
  fire: Flame,
  wind: Wind,
  brown: AudioWaveform,
  white: AudioLines,
};

function SoundIcon({ id, active }: { id: SoundId; active: boolean }) {
  const I = ICONS[id];
  return <I size={16} className={`user-icon shrink-0 ${active ? "text-accent" : "text-muted"}`} aria-hidden />;
}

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
        {playing ? t("Pause sounds") : t("Play sounds")}
      </button>
      <div className={compact ? "grid grid-cols-2 gap-x-4 gap-y-2" : "flex flex-col gap-2"}>
        {SOUNDS.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-sm">
            <SoundIcon id={s.id} active={volumes[s.id] > 0} />
            <span className={`w-24 shrink-0 truncate ${volumes[s.id] > 0 ? "" : "text-muted"}`}>{s.label}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volumes[s.id]}
              onChange={(e) => setAmbientVolume(s.id, Number(e.target.value))}
              className="min-w-0 flex-1 accent-[var(--accent)]"
              aria-label={t("{label} volume", { label: s.label })}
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
      <h3 className="mb-3 text-sm font-semibold">{cfg.title || t("Focus sounds")}</h3>
      <AmbientMixer />
    </div>
  );
}
