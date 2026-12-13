"use client";

/**
 * Spotify widget: what's playing on your Spotify, with controls. Three looks, after Spotify's own
 * miniplayer: a slim Mini bar, a big Cover (the picture-in-picture look) and a Player with Next up.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ListMusic,
  Loader2,
  LogOut,
  MonitorSpeaker,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  SERVER_SPOTIFY,
  SPOTIFY_CLIENT_ID,
  connectSpotify,
  coverColor,
  disconnectSpotify,
  getSpotify,
  playInBrowser,
  progressNow,
  spotifyDevices,
  spotifyNext,
  spotifyPause,
  spotifyPlay,
  spotifyPrevious,
  spotifyRedirectUri,
  spotifyRepeat,
  spotifySeek,
  spotifyShuffle,
  spotifySkipTo,
  spotifyTransfer,
  spotifyVolume,
  subscribeSpotify,
  type SpotifyPlayback,
  type SpotifyState,
  type SpotifyTrack,
} from "@/lib/spotify";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { Field, MenuItem, Popover } from "../ui";
import { WidgetTitle } from "./WidgetTitle";
import { useWidgetConfig } from "./FocusWidgets";

export type SpotifyStyle = "mini" | "cover" | "queue";

export function useSpotify(): SpotifyState {
  return useSyncExternalStore(subscribeSpotify, getSpotify, () => SERVER_SPOTIFY);
}

function clientIdFor(cfg: WidgetConfigs["spotify"]) {
  return (cfg.clientId || SPOTIFY_CLIENT_ID).trim();
}

/** Spotify's logo, for the sign-in button and the corner of the player. */
function SpotifyLogo({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden fill="currentColor">
      <path d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm5.5 17.3a.75.75 0 0 1-1 .25c-2.85-1.74-6.45-2.14-10.68-1.17a.75.75 0 1 1-.34-1.46c4.63-1.06 8.6-.6 11.78 1.35.36.22.47.69.25 1.03Zm1.47-3.26a.94.94 0 0 1-1.29.31c-3.27-2-8.24-2.59-12.1-1.42a.94.94 0 1 1-.54-1.8c4.41-1.34 9.9-.69 13.62 1.6.44.27.58.85.31 1.3Zm.13-3.4C15.18 8.31 8.73 8.1 5 9.23a1.13 1.13 0 1 1-.65-2.16c4.28-1.3 11.4-1.05 15.9 1.62a1.13 1.13 0 0 1-1.15 1.95Z" />
    </svg>
  );
}

/** Re-render every half second while music plays, so the progress bar moves. */
function useTicker(on: boolean) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [on]);
}

/** The cover's colour, for the background (null until known, or when the picture can't be read). */
function useCoverColor(url?: string) {
  const [c, setC] = useState<{ url?: string; color: string | null }>({ color: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    coverColor(url).then((color) => live && setC({ url, color }));
    return () => {
      live = false;
    };
  }, [url]);
  return c.url === url ? c.color : null;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function SpotifyWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["spotify"];
  const sp = useSpotify();
  const style: SpotifyStyle = cfg.style ?? "mini";
  const p = sp.playback;
  const track = p?.track ?? null;
  useTicker(!!p?.isPlaying);
  const color = useCoverColor(cfg.tint === false ? undefined : track?.image);
  const clientId = clientIdFor(cfg);

  if (!clientId) {
    return (
      <button onClick={onEdit} className="card w-full p-4 text-left text-sm">
        <span className="mb-1 flex items-center gap-2 font-semibold">
          <SpotifyLogo className="text-[#1DB954]" /> Spotify
        </span>
        <span className="text-muted">Needs a one-time setup. Click to see how.</span>
      </button>
    );
  }

  if (!sp.signedIn || (sp.clientId && sp.clientId !== clientId)) {
    return (
      <div className="card flex items-center gap-3 p-4">
        <SpotifyLogo size={28} className="shrink-0 text-[#1DB954]" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{cfg.title || "Spotify"}</div>
          <div className="text-xs text-muted">{sp.error ?? "See and control what you're playing."}</div>
        </div>
        <button className="btn btn-primary shrink-0" onClick={() => connectSpotify(clientId)}>
          Connect
        </button>
      </div>
    );
  }

  const tinted = cfg.tint !== false;
  // Spotify-like dark player tinted with the cover. Without a colour yet: a neutral dark.
  // Colours of the bar, buttons and hover, as variables so the same markup works in both looks.
  const shell = (
    tinted
      ? {
          background: `linear-gradient(160deg, ${color ?? "#2a2a2a"} 0%, color-mix(in srgb, ${color ?? "#2a2a2a"} 55%, #121212) 100%)`,
          color: "#fff",
          transition: "background 600ms",
          "--sp-btn": "#fff",
          "--sp-btn-fg": "#000",
          "--sp-bar": "rgb(255 255 255 / 0.2)",
          "--sp-fill": "#fff",
          "--sp-hover": "rgb(255 255 255 / 0.1)",
          "--sp-line": "rgb(255 255 255 / 0.1)",
        }
      : {
          "--sp-btn": "var(--text)",
          "--sp-btn-fg": "var(--surface)",
          "--sp-bar": "var(--line)",
          "--sp-fill": "var(--text)",
          "--sp-hover": "var(--hover)",
          "--sp-line": "var(--line)",
        }
  ) as unknown as React.CSSProperties;
  const cls = `card overflow-hidden ${tinted ? "border-transparent" : ""}`;

  if (!sp.loaded) {
    return (
      <div className={`${cls} flex items-center justify-center p-6`} style={shell}>
        <Loader2 size={18} className="animate-spin opacity-60" />
      </div>
    );
  }

  if (!track) return <Idle cls={cls} shell={shell} sp={sp} title={cfg.title} />;

  if (style === "cover") return <CoverStyle cls={cls} shell={shell} sp={sp} p={p!} track={track} />;
  if (style === "queue")
    return <QueueStyle cls={cls} shell={shell} sp={sp} p={p!} track={track} count={cfg.queueCount ?? 4} />;
  return <MiniStyle cls={cls} shell={shell} sp={sp} p={p!} track={track} />;
}

type StyleProps = { cls: string; shell: React.CSSProperties; sp: SpotifyState; p: SpotifyPlayback; track: SpotifyTrack };

// ---------------------------------------------------------------------------------------------
// Mini: cover, title and buttons on one line, a thin progress bar under it
// ---------------------------------------------------------------------------------------------

function MiniStyle({ cls, shell, sp, p, track }: StyleProps) {
  return (
    <div className={`${cls} @container flex h-full flex-col justify-center`} style={shell}>
      <div className="flex items-center gap-3 p-2.5 pr-3">
        <Cover track={track} className="h-12 w-12 rounded-md" />
        <TrackText track={track} />
        <div className="flex shrink-0 items-center">
          <IconBtn label="Previous" onClick={spotifyPrevious} className="hidden @[260px]:flex">
            <SkipBack size={16} fill="currentColor" />
          </IconBtn>
          <PlayBtn p={p} sp={sp} size={34} />
          <IconBtn label="Next" onClick={spotifyNext}>
            <SkipForward size={16} fill="currentColor" />
          </IconBtn>
        </div>
      </div>
      <Progress p={p} thin />
      <Notes sp={sp} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Cover: the picture-in-picture look. The cover fills the widget; title and controls sit on it.
// ---------------------------------------------------------------------------------------------

function CoverStyle({ cls, shell, sp, p, track }: StyleProps) {
  return (
    <div className={`${cls} relative flex h-full flex-col`} style={shell}>
      <div className="relative min-h-0 flex-1">
        <Cover track={track} className="aspect-square h-full w-full" />
        <div className="absolute top-2 left-2 rounded-full bg-black/40 p-1 text-white backdrop-blur-sm">
          <SpotifyLogo size={14} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 px-4 pb-2 text-white">
          <div className="truncate text-base font-bold">{track.name}</div>
          <div className="truncate text-sm opacity-80">{track.artists}</div>
        </div>
      </div>
      <div className="px-3 pt-1 pb-3">
        <Progress p={p} times />
        <Controls p={p} sp={sp} />
        <Notes sp={sp} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Player with Next up: the full player and the songs that come after this one
// ---------------------------------------------------------------------------------------------

function QueueStyle({ cls, shell, sp, p, track, count }: StyleProps & { count: number }) {
  const next = sp.queue.slice(0, count);
  return (
    <div className={`${cls} flex h-full flex-col`} style={shell}>
      <div className="flex items-center gap-3 p-3 pb-1">
        <Cover track={track} className="h-16 w-16 rounded-md shadow-md" />
        <TrackText track={track} big />
        <SpotifyLogo size={18} className="shrink-0 self-start opacity-70" />
      </div>
      <div className="px-3">
        <Progress p={p} times />
        <Controls p={p} sp={sp} />
        <Notes sp={sp} />
      </div>
      {next.length > 0 && (
        <div className="mt-1 min-h-0 flex-1 border-t border-[var(--sp-line)] px-1.5 pt-2 pb-2">
          <div className="flex items-center gap-1.5 px-1.5 pb-1 text-xs font-semibold opacity-70">
            <ListMusic size={13} /> Next up
          </div>
          <ul>
            {next.map((t, i) => (
              <li key={`${t.id}-${i}`}>
                <button
                  className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left hover:bg-[var(--sp-hover)]"
                  onClick={() => spotifySkipTo(i)}
                  title="Play now"
                >
                  <Cover track={t} className="h-9 w-9 rounded" small />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{t.name}</span>
                    <span className="block truncate text-xs opacity-65">{t.artists}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums opacity-55">{fmt(t.durationMs)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

function Idle({ cls, shell, sp, title }: { cls: string; shell: React.CSSProperties; sp: SpotifyState; title?: string }) {
  return (
    <div className={`${cls} p-4`} style={shell}>
      <div className="mb-2 flex items-center gap-2">
        <SpotifyLogo className="text-[#1DB954]" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title || "Spotify"}</span>
        <DeviceMenu sp={sp} />
      </div>
      <p className="mb-3 text-xs opacity-70">Nothing is playing. Start Spotify on a device, or play it right here.</p>
      <button className="btn btn-primary w-full justify-center" onClick={() => playInBrowser()} disabled={sp.web === "loading"}>
        {sp.web === "loading" ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Play in this browser
      </button>
      <Notes sp={sp} />
    </div>
  );
}

function Cover({
  track,
  className,
  small,
}: {
  track: SpotifyTrack;
  className: string;
  small?: boolean;
}) {
  const src = small ? (track.thumb ?? track.image) : track.image;
  if (!src) return <div className={`${className} shrink-0 bg-[var(--sp-bar)]`} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className={`${className} shrink-0 object-cover select-none`}
      draggable={false}
    />
  );
}

function TrackText({ track, big }: { track: SpotifyTrack; big?: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <a
        href={`https://open.spotify.com/${track.uri.split(":")[1]}/${track.id}`}
        target="_blank"
        rel="noreferrer"
        className={`block truncate font-semibold hover:underline ${big ? "text-base" : "text-sm"}`}
      >
        {track.name}
      </a>
      <div className={`truncate opacity-70 ${big ? "text-sm" : "text-xs"}`}>{track.artists}</div>
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  children,
  active,
  className = "",
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  className?: string;
}) {
  return (
    <button
      className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-opacity hover:bg-[var(--sp-hover)] ${
        active ? "text-[#1ed760] opacity-100" : "opacity-80 hover:opacity-100"
      } ${className}`}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {children}
      {active && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#1ed760]" aria-hidden />}
    </button>
  );
}

function PlayBtn({ p, sp, size = 40 }: { p: SpotifyPlayback; sp: SpotifyState; size?: number }) {
  const busy = sp.web === "loading";
  return (
    <button
      className="flex shrink-0 items-center justify-center rounded-full bg-[var(--sp-btn)] text-[var(--sp-btn-fg)] transition-transform hover:scale-105"
      style={{ width: size, height: size }}
      onClick={() => (p.isPlaying ? spotifyPause() : spotifyPlay())}
      aria-label={p.isPlaying ? "Pause" : "Play"}
      title={p.isPlaying ? "Pause" : "Play"}
    >
      {busy ? (
        <Loader2 size={size * 0.45} className="animate-spin" />
      ) : p.isPlaying ? (
        <Pause size={size * 0.45} fill="currentColor" />
      ) : (
        <Play size={size * 0.45} fill="currentColor" className="ml-0.5" />
      )}
    </button>
  );
}

function Controls({ p, sp }: { p: SpotifyPlayback; sp: SpotifyState }) {
  const nextRepeat = p.repeat === "off" ? "context" : p.repeat === "context" ? "track" : "off";
  return (
    <div className="flex items-center justify-between gap-1">
      <IconBtn label={p.shuffle ? "Shuffle off" : "Shuffle"} active={p.shuffle} onClick={() => spotifyShuffle(!p.shuffle)}>
        <Shuffle size={16} />
      </IconBtn>
      <div className="flex items-center gap-1">
        <IconBtn label="Previous" onClick={spotifyPrevious}>
          <SkipBack size={18} fill="currentColor" />
        </IconBtn>
        <PlayBtn p={p} sp={sp} />
        <IconBtn label="Next" onClick={spotifyNext}>
          <SkipForward size={18} fill="currentColor" />
        </IconBtn>
      </div>
      <div className="flex items-center">
        <IconBtn
          label={p.repeat === "off" ? "Repeat" : p.repeat === "context" ? "Repeat one" : "Repeat off"}
          active={p.repeat !== "off"}
          onClick={() => spotifyRepeat(nextRepeat)}
        >
          {p.repeat === "track" ? <Repeat1 size={16} /> : <Repeat size={16} />}
        </IconBtn>
        <DeviceMenu sp={sp} />
      </div>
    </div>
  );
}

/** Where it plays, the volume, and moving it to another device. */
function DeviceMenu({ sp }: { sp: SpotifyState }) {
  const [devices, setDevices] = useState<{ id: string; name: string; type: string; is_active: boolean }[]>([]);
  const dev = sp.playback?.device;
  const vol = dev?.volume ?? null;
  const VolIcon = vol === 0 ? VolumeX : vol !== null && vol < 50 ? Volume1 : Volume2;
  return (
    <Popover
      width={240}
      align="right"
      trigger={({ toggle }) => (
        <button
          className="flex h-8 w-8 items-center justify-center rounded-full opacity-80 hover:bg-[var(--sp-hover)] hover:opacity-100"
          title={dev ? `Playing on ${dev.name}` : "Devices"}
          aria-label="Devices and volume"
          onClick={() => {
            spotifyDevices().then(setDevices);
            toggle();
          }}
        >
          <MonitorSpeaker size={16} />
        </button>
      )}
    >
      {(close) => (
        <div className="text-text">
          {dev && vol !== null && (
            <label className="flex items-center gap-2 px-2 py-1.5">
              <VolIcon size={15} className="shrink-0 text-muted" aria-hidden />
              <input
                type="range"
                min={0}
                max={100}
                value={vol}
                onChange={(e) => spotifyVolume(Number(e.target.value))}
                className="min-w-0 flex-1 accent-[#1DB954]"
                aria-label="Volume"
              />
            </label>
          )}
          <div className="px-2 pt-1 pb-0.5 text-[11px] font-medium text-muted">Play on</div>
          {devices.map((d) => (
            <MenuItem
              key={d.id}
              active={d.is_active}
              onClick={() => {
                spotifyTransfer(d.id);
                close();
              }}
            >
              {d.name}
            </MenuItem>
          ))}
          {!devices.some((d) => d.id === sp.webDeviceId) && (
            <MenuItem
              onClick={() => {
                playInBrowser();
                close();
              }}
            >
              This browser
            </MenuItem>
          )}
          <div className="my-1 border-t border-line" />
          <MenuItem
            onClick={() => {
              disconnectSpotify();
              close();
            }}
          >
            <span className="flex items-center gap-2 text-muted">
              <LogOut size={13} /> Disconnect Spotify
            </span>
          </MenuItem>
        </div>
      )}
    </Popover>
  );
}

function Progress({ p, thin, times }: { p: SpotifyPlayback; thin?: boolean; times?: boolean }) {
  const dur = p.track?.durationMs ?? 0;
  const at = progressNow(p);
  const pct = dur ? (at / dur) * 100 : 0;
  if (thin) {
    return (
      <div className="h-[3px] w-full bg-[var(--sp-bar)]">
        <div className="h-full bg-[var(--sp-fill)]" style={{ width: `${pct}%` }} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 py-1 text-[11px] tabular-nums">
      {times && <span className="w-8 text-right opacity-60">{fmt(at)}</span>}
      <div className="group/bar relative h-3 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--sp-bar)]">
          <div className="h-full rounded-full bg-[var(--sp-fill)] group-hover/bar:bg-[#1ed760]" style={{ width: `${pct}%` }} />
        </div>
        <input
          type="range"
          min={0}
          max={dur || 1}
          value={at}
          onChange={(e) => spotifySeek(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Position in the song"
        />
      </div>
      {times && <span className="w-8 opacity-60">{fmt(dur)}</span>}
    </div>
  );
}

function Notes({ sp }: { sp: SpotifyState }) {
  if (sp.premiumNeeded)
    return <p className="px-3 pb-2 text-[11px] opacity-75">Controlling playback needs Spotify Premium.</p>;
  if (sp.error) return <p className="px-3 pb-2 text-[11px] opacity-75">{sp.error}</p>;
  return null;
}

// ---------------------------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------------------------

const STYLES: { id: SpotifyStyle; label: string; hint: string }[] = [
  { id: "mini", label: "Mini", hint: "One slim line" },
  { id: "cover", label: "Cover", hint: "Big album art" },
  { id: "queue", label: "Next up", hint: "Player and queue" },
];

export function SpotifyEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"spotify">(widget);
  const sp = useSpotify();
  const style = cfg.style ?? "mini";
  // The editor only opens after a click, so the window is always there.
  const origin = typeof window === "undefined" ? "" : spotifyRedirectUri();
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-muted">Style</span>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {STYLES.map((s) => (
          <button
            key={s.id}
            onClick={() => set({ style: s.id })}
            className={`rounded-lg border px-2 py-2 text-left ${style === s.id ? "border-accent bg-hover" : "border-line"}`}
          >
            <span className="block text-sm font-medium">{s.label}</span>
            <span className="block text-xs text-muted">{s.hint}</span>
          </button>
        ))}
      </div>
      {style === "queue" && (
        <Field label="Songs in Next up">
          <input
            type="number"
            min={1}
            max={10}
            className="input"
            value={cfg.queueCount ?? 4}
            onChange={(e) => set({ queueCount: Math.max(1, Math.min(10, Number(e.target.value) || 4)) })}
          />
        </Field>
      )}
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cfg.tint !== false} onChange={(e) => set({ tint: e.target.checked })} />
        Dark player coloured by the album cover (off: follows your theme)
      </label>
      <WidgetTitle widget={widget} label="Title (shown before you connect)" />

      <details className="mt-2 rounded-lg border border-line p-3 text-sm" open={!clientIdFor(cfg)}>
        <summary className="cursor-pointer font-medium">Spotify app setup</summary>
        <div className="mt-2 space-y-2 text-xs text-muted">
          <p>
            Spotify only lets an app connect when it&apos;s registered. Once per site (whoever runs it does this):
          </p>
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Go to{" "}
              <a className="underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
                developer.spotify.com/dashboard
              </a>{" "}
              (needs a Premium account) and create an app. Tick <b>Web API</b> and <b>Web Playback SDK</b>.
            </li>
            <li>
              Add this Redirect URI: <code className="rounded bg-hover px-1 break-all text-text">{origin || "…/spotify-callback"}</code>
            </li>
            <li>
              Under <b>User Management</b>, add the Spotify email of everyone who will use it (up to 5).
            </li>
            <li>Paste the app&apos;s Client ID below.</li>
          </ol>
        </div>
        <div className="mt-3">
          <Field label={SPOTIFY_CLIENT_ID ? "Client ID (empty = the site's own app)" : "Client ID"}>
            <input
              className="input font-mono"
              placeholder={SPOTIFY_CLIENT_ID || "32 letters and numbers"}
              defaultValue={cfg.clientId ?? ""}
              onChange={(e) => set({ clientId: e.target.value.trim() || undefined })}
            />
          </Field>
        </div>
      </details>
      {sp.signedIn && (
        <button className="btn mt-3" onClick={disconnectSpotify}>
          <LogOut size={14} /> Disconnect Spotify
        </button>
      )}
    </div>
  );
}
