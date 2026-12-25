"use client";

/**
 * The Spotify widget's account mode: log in with Spotify, then see and control what's playing on any of
 * your devices (phone, desktop app, this browser). Everything it shows comes from Spotify's own player API
 * (src/lib/spotify.ts); nothing is worked out by the site.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Laptop,
  LogOut,
  Monitor,
  Music,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Speaker,
  X,
} from "lucide-react";
import {
  SPOTIFY_CLIENT_ID,
  currentProgress,
  playInThisBrowser,
  spotifyControls,
  spotifyLogin,
  spotifyLogout,
  useSpotifyNow,
  type NowPlaying,
  type SpotifyDevice,
} from "@/lib/spotify";
import { Popover } from "@/components/ui";
import { t } from "@/lib/i18n";
import { ProgressBar } from "./PlayerBits";

// ---------- How many account widgets are on screen (the corner player hides while one is) ----------

let shown = 0;
const shownListeners = new Set<() => void>();
function useMarkShown() {
  useEffect(() => {
    shown++;
    shownListeners.forEach((l) => l());
    return () => {
      shown--;
      shownListeners.forEach((l) => l());
    };
  }, []);
}
export function useAccountWidgetShown() {
  return useSyncExternalStore(
    (l) => {
      shownListeners.add(l);
      return () => shownListeners.delete(l);
    },
    () => shown > 0,
    () => false,
  );
}

/** The progress moving along between Spotify's updates. */
function useProgress(n: NowPlaying | null) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!n?.playing) return;
    const id = setInterval(() => setTick(Date.now()), 500);
    return () => clearInterval(id);
  }, [n?.playing]);
  return n ? currentProgress(n, Math.max(tick, n.at)) : 0;
}

const deviceIcon = (type: string) =>
  type === "Smartphone" ? Smartphone : type === "Computer" ? Laptop : type === "Speaker" ? Speaker : Monitor;

/** Icon only: the device's name is in the tooltip, for the compact widget. */
function DevicePicker({ current, iconOnly = false }: { current: NowPlaying["device"]; iconOnly?: boolean }) {
  const [devices, setDevices] = useState<SpotifyDevice[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const Icon = deviceIcon(current?.type ?? "");
  return (
    <Popover
      align="right"
      width={240}
      trigger={({ toggle }) => (
        <button
          className={`flex items-center rounded-full text-xs text-accent hover:bg-hover ${iconOnly ? "h-8 w-8 justify-center" : "max-w-full min-w-0 gap-1.5 px-2 py-1"}`}
          onClick={() => {
            setDevices(null);
            setErr(null);
            spotifyControls.devices().then(setDevices);
            toggle();
          }}
          title={iconOnly && current ? `${t("Choose where it plays")} (${current.name})` : t("Choose where it plays")}
        >
          <Icon size={iconOnly ? 15 : 13} className="shrink-0" />
          <span className={iconOnly ? "sr-only" : "truncate"}>{current?.name ?? t("Choose a device")}</span>
        </button>
      )}
    >
      {(close) => (
        <div className="p-1">
          <div className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">{t("Play on")}</div>
          {devices === null ? (
            <div className="px-2 py-1.5 text-sm text-muted">{t("Loading…")}</div>
          ) : (
            devices
              .filter((d) => d.name !== "studydough")
              .map((d) => {
                const I = deviceIcon(d.type);
                return (
                  <button
                    key={d.id}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${d.active ? "text-accent" : ""}`}
                    onClick={() => {
                      spotifyControls.transfer(d.id);
                      close();
                    }}
                  >
                    <I size={14} className="shrink-0" />
                    <span className="truncate">{d.name}</span>
                  </button>
                );
              })
          )}
          <button
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
            onClick={() =>
              playInThisBrowser()
                .then(close)
                .catch((e: Error) =>
                  setErr(
                    e.message === "premium"
                      ? t("Playing in the browser needs Spotify Premium.")
                      : t("Couldn't start Spotify in this browser."),
                  ),
                )
            }
          >
            <Laptop size={14} className="shrink-0" />
            <span className="truncate">{t("This browser")}</span>
          </button>
          {err && <p className="px-2 py-1 text-xs text-danger">{err}</p>}
        </div>
      )}
    </Popover>
  );
}

/** Compact: no shuffle, and closer together. */
function Controls({ n, size = 38, compact = false }: { n: NowPlaying; size?: number; compact?: boolean }) {
  const small = `flex shrink-0 items-center justify-center rounded-full hover:bg-hover ${compact ? "h-8 w-8" : "h-9 w-9"}`;
  return (
    <div className={`flex items-center ${compact ? "gap-0.5" : "gap-1"}`}>
      {!compact && (
        <button
          className={`${small} ${n.shuffle ? "text-accent" : "text-muted"}`}
          onClick={() => spotifyControls.shuffle(!n.shuffle)}
          aria-label={t("Shuffle")}
          title={t("Shuffle")}
          aria-pressed={n.shuffle}
        >
          <Shuffle size={15} />
        </button>
      )}
      <button
        className={small}
        onClick={() => spotifyControls.previous()}
        aria-label={t("Previous")}
        title={t("Previous")}
      >
        <SkipBack size={16} fill="currentColor" />
      </button>
      <button
        className="flex shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg hover:opacity-90"
        style={{ width: size, height: size }}
        onClick={() => (n.playing ? spotifyControls.pause() : spotifyControls.play())}
        aria-label={n.playing ? t("Pause") : t("Play")}
        title={n.playing ? t("Pause") : t("Play")}
      >
        {n.playing ? (
          <Pause size={Math.round(size * 0.42)} fill="currentColor" />
        ) : (
          <Play size={Math.round(size * 0.42)} fill="currentColor" className="ml-0.5" />
        )}
      </button>
      <button className={small} onClick={() => spotifyControls.next()} aria-label={t("Next")} title={t("Next")}>
        <SkipForward size={16} fill="currentColor" />
      </button>
    </div>
  );
}

/** The widget itself. Compact is one row: cover, song, buttons, with a thin progress line under it. */
export function SpotifyAccountWidget({ title, compact = false }: { title?: string; compact?: boolean }) {
  useMarkShown();
  const { loggedIn, now, status, error } = useSpotifyNow();
  const pos = useProgress(now);
  const [busy, setBusy] = useState(false);

  const shell = (children: React.ReactNode) => (
    <div>
      {title && !compact && <div className="px-1 pb-1.5 text-sm font-semibold">{title}</div>}
      <div className={compact ? "card @container px-3 py-2" : "card p-3"}>{children}</div>
    </div>
  );

  if (!SPOTIFY_CLIENT_ID)
    return shell(<p className="text-sm text-muted">{t("Logging in with Spotify isn't set up on this site yet.")}</p>);

  const logIn = () => {
    setBusy(true);
    spotifyLogin().catch(() => setBusy(false));
  };

  if (!loggedIn && compact)
    return shell(
      <div className="flex items-center gap-2.5">
        <Music size={18} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{title || t("Spotify")}</span>
        <button className="btn btn-primary shrink-0 text-sm" disabled={busy} onClick={logIn}>
          {t("Log in with Spotify")}
        </button>
      </div>,
    );

  if (!loggedIn)
    return shell(
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <Music size={22} className="text-accent" />
        <p className="text-sm text-muted">
          {t("See and control what you're playing on your phone, computer or here.")}
        </p>
        <button className="btn btn-primary text-sm" disabled={busy} onClick={logIn}>
          {t("Log in with Spotify")}
        </button>
        <p className="text-xs text-muted">{t("Needs Spotify Premium.")}</p>
      </div>,
    );

  const logout = (
    <button
      className="icon-btn"
      onClick={spotifyLogout}
      title={t("Log out of Spotify")}
      aria-label={t("Log out of Spotify")}
    >
      <LogOut size={13} />
    </button>
  );

  if (status === "error" && !now)
    return shell(
      <div className="flex items-start gap-2">
        <p className="flex-1 text-sm text-muted">
          {error === "forbidden"
            ? t(
                "Spotify said no. Your Spotify account has to be on this site's list of allowed users (ask whoever runs studydough) and have Premium.",
              )
            : error === "busy"
              ? t("Spotify is busy. Trying again in a moment…")
              : t("Couldn't reach Spotify. Trying again…")}
        </p>
        {logout}
      </div>,
    );

  if (compact)
    return shell(
      <>
        <div className="flex items-center gap-2.5">
          {now?.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={now.cover} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover shadow-sm" />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-hover text-accent">
              <Music size={16} />
            </div>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold" title={now?.title}>
              {now?.title ?? (status === "idle" ? t("Loading…") : t("Nothing playing"))}
            </div>
            {now && (
              <div className="truncate text-xs text-muted" title={now.artist}>
                {now.artist}
              </div>
            )}
          </div>
          {now && <Controls n={now} size={34} compact />}
          {/* In a narrow sidebar the song's name needs the room more than the device picker. */}
          <div className={now ? "hidden shrink-0 @min-[17rem]:block" : "shrink-0"}>
            <DevicePicker current={now?.device ?? null} iconOnly />
          </div>
        </div>
        {now && (
          <ProgressBar
            pos={pos / 1000}
            dur={now.duration / 1000}
            seek={(s) => spotifyControls.seek(s * 1000)}
            className="mt-2"
            track="bg-line"
            fill="bg-accent"
            slim
          />
        )}
      </>,
    );

  if (!now)
    return shell(
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-hover text-accent">
          <Music size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{status === "idle" ? t("Loading…") : t("Nothing playing")}</div>
          <div className="text-xs text-muted">{t("Start music in Spotify on any device, or play it here.")}</div>
        </div>
        <DevicePicker current={null} />
        {logout}
      </div>,
    );

  return shell(
    <div>
      <div className="flex items-center gap-3">
        {now.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={now.cover} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover shadow-sm" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-hover text-accent">
            <Music size={20} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{now.title}</div>
          <div className="truncate text-xs text-muted">{now.artist}</div>
        </div>
        {logout}
      </div>
      <ProgressBar
        pos={pos / 1000}
        dur={now.duration / 1000}
        seek={(s) => spotifyControls.seek(s * 1000)}
        className="mt-2.5"
        track="bg-line"
        fill="bg-accent"
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        <Controls n={now} />
        <div className="min-w-0">
          <DevicePicker current={now.device} />
        </div>
      </div>
    </div>,
  );
}

/**
 * The account corner player stays once something played in this tab, paused too, until you close it with the
 * cross. Closed, it comes back the next time Spotify starts playing. Kept outside the component: it's mounted
 * again on every page.
 */
const mini = { seen: false, closed: false, wasPlaying: false };
const miniListeners = new Set<() => void>();
let miniVersion = 0;
const setMini = (patch: Partial<typeof mini>) => {
  Object.assign(mini, patch);
  miniVersion++;
  miniListeners.forEach((l) => l());
};
const subscribeMini = (l: () => void) => {
  miniListeners.add(l);
  return () => {
    miniListeners.delete(l);
  };
};

/** The corner player for your Spotify account, while no account widget is on the page. */
export function SpotifyAccountMini() {
  const { now } = useSpotifyNow();
  const pos = useProgress(now);
  const [hover, setHover] = useState(false);
  useSyncExternalStore(
    subscribeMini,
    () => miniVersion,
    () => 0,
  );
  const playing = !!now?.playing;
  useEffect(() => {
    if (playing && !mini.wasPlaying) setMini({ seen: true, closed: false, wasPlaying: true });
    else if (!playing && mini.wasPlaying) setMini({ wasPlaying: false });
  }, [playing]);
  if (!now || mini.closed || (!playing && !mini.seen && !hover)) return null;
  return (
    <div
      className={`relative isolate max-w-full overflow-hidden rounded-2xl text-sm text-text shadow-xl ring-1 ring-white/40 backdrop-blur-[5px] backdrop-saturate-150 transition-[width] duration-200 ${
        hover ? "w-72 px-3 pt-2 pb-2.5" : "w-56 px-3 py-1.5"
      }`}
      role="region"
      aria-label={t("Now playing on Spotify")}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onClick={(e) => (e.nativeEvent as PointerEvent).pointerType !== "mouse" && setHover((v) => !v)}
    >
      <div className="liquid-glass" aria-hidden />
      <div className="flex items-center gap-2">
        {now.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={now.cover}
            alt=""
            className={`shrink-0 rounded-md object-cover shadow-sm transition-all ${hover ? "h-10 w-10" : "h-6 w-6"}`}
          />
        ) : (
          <Music size={14} className="shrink-0" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{now.title}</span>
          {hover && <span className="block truncate text-xs opacity-75">{now.artist}</span>}
        </span>
        {!hover && (
          <button
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-text/10"
            onClick={(e) => {
              e.stopPropagation();
              if (now.playing) spotifyControls.pause();
              else spotifyControls.play();
            }}
            aria-label={now.playing ? t("Pause") : t("Play")}
          >
            {now.playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
        )}
        <button
          className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-80 hover:bg-text/10 hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            setHover(false);
            setMini({ closed: true });
          }}
          aria-label={t("Close")}
          title={t("Close")}
        >
          <X size={14} />
        </button>
      </div>
      {hover ? (
        <div onClick={(e) => e.stopPropagation()}>
          <ProgressBar
            pos={pos / 1000}
            dur={now.duration / 1000}
            seek={(s) => spotifyControls.seek(s * 1000)}
            className="mt-2"
            track="bg-text/15"
            fill="bg-accent"
          />
          <div className="mt-0.5 flex items-center justify-between">
            <Controls n={now} size={34} />
            {now.device && <span className="truncate pl-2 text-[11px] opacity-70">{now.device.name}</span>}
          </div>
        </div>
      ) : (
        <div className="mt-1 h-0.5 rounded-full bg-text/15" aria-hidden>
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${(pos / Math.max(1, now.duration)) * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}
