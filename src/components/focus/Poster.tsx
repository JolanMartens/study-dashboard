"use client";

/**
 * The poster around a timer: a ring with the time (or the break clock) and the controls. It shows whatever
 * useTimer() gives: your own timer, or the room's while you're in a study room. The ring, label
 * and buttons are colored, or with `block` they're white on a colored block (the --poster-* colors in globals.css).
 * `big` is focus mode, otherwise it's the study room card.
 */
import { Coffee, Pause, Play, RotateCcw, SkipForward, Square, Trash2 } from "lucide-react";
import { askConfirm } from "../Dialogs";
import { PHASE_LABEL, formatHM, useTimer, useTimerPaused } from "./TimerProvider";
import { BreakQrButton } from "./BreakQr";
import { PauseFace, PauseRipple } from "./Paused";
import { SteamCup } from "./SteamCup";
import { clock } from "./clock";
import { t } from "@/lib/i18n";

/** A round see-through button on the poster. */
export const POSTER_BTN =
  "flex h-12 w-12 items-center justify-center rounded-full bg-(--poster-btn) text-(--poster-ink) transition hover:bg-(--poster-btn-hover) disabled:opacity-40";
/** The main one (start and pause), and one that's switched on. */
export const POSTER_BTN_MAIN =
  "flex h-12 w-12 items-center justify-center rounded-full bg-(--poster-main) text-(--poster-main-ink) shadow transition active:scale-95";
export const POSTER_BTN_ON = "bg-(--poster-main)! text-(--poster-main-ink)!";

/** Its color follows the state: accent while you study, green on a break, amber while paused. The controls go in as children. */
export function Poster({
  big = false,
  block = false,
  children,
}: {
  big?: boolean;
  block?: boolean;
  children: React.ReactNode;
}) {
  const { mode, state, rounds, room, flow } = useTimer();
  const paused = useTimerPaused();
  const free = mode === "stopwatch";
  const resting = flow.away || (!free && state.phase !== "focus");
  const round = room ? String(state.round + 1) : `${(state.round % rounds) + 1}/${rounds}`;
  return (
    <div
      data-resting={resting || undefined}
      data-paused={paused || undefined}
      className={`poster flex flex-col justify-center transition-colors duration-700 ${
        block
          ? "poster-block relative isolate gap-3 overflow-hidden rounded-2xl p-5"
          : `items-center ${big ? "gap-8 py-6" : "gap-4 py-2"}`
      }`}
    >
      {block && (
        <>
          <div className="absolute -top-16 -right-16 -z-10 h-48 w-48 rounded-full bg-white/10" />
          <div className="absolute -bottom-20 -left-10 -z-10 h-56 w-56 rounded-full bg-black/10" />
        </>
      )}
      <div className="flex items-center gap-2 text-sm font-semibold tracking-[0.2em] text-(--poster-ink) uppercase transition-colors duration-700">
        <span className="opacity-85">
          {flow.away
            ? t("Break")
            : free
              ? room
                ? t("Free timer")
                : t("Stopwatch")
              : state.phase === "focus"
                ? t("Focus") + t(" · round {v}", { v: round })
                : room
                  ? t("Break")
                  : PHASE_LABEL[state.phase]}
        </span>
        {/* Taller than the line, but it takes no extra room, so nothing moves when your break starts. */}
        <BreakQrButton className="-my-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--poster-btn) transition hover:bg-(--poster-btn-hover)" />
      </div>
      {/* The ring and the break clock sit on top of each other and hand over with a slide and fade. */}
      <div className="relative grid w-full place-items-center">
        <div
          className={`poster-face col-start-1 row-start-1 flex w-full justify-center ${flow.away ? "" : "poster-face-on"}`}
        >
          <PosterRing big={big} block={block} />
        </div>
        <div
          className={`poster-face poster-face-break col-start-1 row-start-1 ${block ? "self-end justify-self-start" : ""} ${flow.away ? "poster-face-on" : ""}`}
          aria-hidden={!flow.away}
        >
          <div
            className={`flex flex-col leading-[0.85] font-black tracking-tighter tabular-nums ${block ? "" : "items-center"}`}
          >
            <SteamCup size={big ? 96 : 52} className="text-(--poster-ink)" />
            <div className={big ? "mt-6 text-7xl sm:text-8xl" : "mt-2 text-6xl"}>{clock(flow.awaySeconds)}</div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/** The controls for your own timer. */
export function SoloButtons() {
  const { mode, stopwatch, state, running, toggle, skip, stop, reset, restart, canRestart, flow } = useTimer();
  const paused = useTimerPaused();
  const free = mode === "stopwatch";
  const on = free ? stopwatch.running : running;
  const started = free ? stopwatch.elapsed > 0 : !!state.startedAt;
  const onBreakPhase = !free && state.phase !== "focus";
  const secs = free ? stopwatch.elapsed : 0;
  const discard = async () => {
    const quick = free && stopwatch.elapsed < 60;
    if (
      quick ||
      (await askConfirm(
        free ? t("Throw away {formatHM}?", { formatHM: formatHM(secs) }) : t("Throw away this block?"),
        {
          body: t("This time won't be saved to your stats. What you already completed or switched from stays saved."),
          ok: t("Throw away"),
          danger: true,
        },
      ))
    )
      (free ? stopwatch.discard : reset)();
  };
  return (
    <div className="flex flex-wrap justify-center gap-3 [@media(hover:none)]:gap-1">
      <Tip
        label={on ? t("Pause") : paused ? t("Resume") : t("Start")}
        caption={on ? t("Pause") : paused ? t("Resume") : t("Start")}
      >
        <button
          className={`${POSTER_BTN_MAIN} ${paused ? "pause-nudge" : ""}`}
          onClick={toggle}
          aria-label={on ? t("Pause") : paused ? t("Resume") : t("Start")}
        >
          {on ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
        </button>
      </Tip>
      {onBreakPhase ? (
        <Tip label={t("Back to focus")} caption={t("Skip")}>
          <button className={POSTER_BTN} onClick={skip} aria-label={t("Back to focus")}>
            <SkipForward size={18} />
          </button>
        </Tip>
      ) : (
        <>
          <Tip
            label={flow.away ? t("I'm back") : t("Take a break")}
            caption={flow.away ? t("I'm back") : t("My break")}
          >
            <button
              className={`${POSTER_BTN} ${flow.away ? POSTER_BTN_ON : ""}`}
              onClick={() => flow.setAway(!flow.away)}
              disabled={!started}
              aria-label={flow.away ? t("I'm back") : t("Take a break")}
            >
              <Coffee size={18} />
            </button>
          </Tip>
          <Tip label={t("Stop & save")} caption={t("Save")}>
            <button className={POSTER_BTN} onClick={stop} disabled={!started} aria-label={t("Stop & save")}>
              <Square size={16} />
            </button>
          </Tip>
          <Tip label={t("Throw this time away")} caption={t("Throw away")}>
            <button className={POSTER_BTN} onClick={discard} disabled={!started} aria-label={t("Throw this time away")}>
              <Trash2 size={17} />
            </button>
          </Tip>
        </>
      )}
      {!free && (
        <Tip label={t("Back to round 1 (your time so far is saved)")} caption={t("Round 1")}>
          <button
            className={POSTER_BTN}
            onClick={restart}
            disabled={!canRestart}
            aria-label={t("Back to round 1 (your time so far is saved)")}
          >
            <RotateCcw size={17} />
          </button>
        </Tip>
      )}
    </div>
  );
}

/** The time in a ring: the free timer goes round once an hour; Pomodoro shows the phase. */
function PosterRing({ big, block }: { big: boolean; block: boolean }) {
  const { mode, stopwatch, left, total } = useTimer();
  const paused = useTimerPaused();
  const free = mode === "stopwatch";
  const sec = free ? stopwatch.elapsed : left;
  const pct = free ? (sec % 3600) / 3600 : total ? 1 - left / total : 0;
  const size = 180;
  const stroke = 8;
  const c = size / 2;
  // Room for the glowing knob, so it never touches the edge.
  const R = c - stroke - 8;
  const C = 2 * Math.PI * R;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`overflow-visible ${paused ? "timer-paused" : ""} ${block ? "" : "poster-glow"} ${big ? "w-[min(100%,54vh)] max-w-[460px] split:w-[min(100%,54vh,100dvh-19rem)]" : "w-[200px] max-w-full"}`}
      role="img"
      aria-label={
        (free ? t("{h} hours {m} minutes", { h, m }) : t("{mm}:{ss} left", { mm: m, ss: s })) +
        (paused ? t(" · paused") : "")
      }
    >
      {paused && <PauseRipple c={c} r={R} stroke={stroke} color="var(--poster-ink)" />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--poster-track)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke="var(--poster-ink)"
        className="timer-arc"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .9s linear, stroke .7s ease" }}
      />
      {pct > 0.01 && (
        <circle
          cx={c}
          cy={c - R}
          r={stroke * 0.85}
          fill="var(--poster-ink)"
          // Turned along with the arc, so it stays on the ring when the time jumps (back from another tab).
          style={{
            filter: "drop-shadow(0 0 8px color-mix(in srgb, var(--poster-ink) 80%, transparent))",
            transform: `rotate(${pct * 360}deg)`,
            transformOrigin: `${c}px ${c}px`,
            transition: "transform .9s linear, fill .7s ease",
          }}
        />
      )}
      <text
        className="timer-time"
        x={c}
        y={c + (h ? 11.5 : 14.5)}
        textAnchor="middle"
        fill="currentColor"
        fontWeight="900"
        fontSize={h ? 33 : 41}
        letterSpacing="-1.5"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {h
          ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
          : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`}
      </text>
      <PauseFace size={size} on={paused} color="var(--poster-ink)" />
    </svg>
  );
}

/**
 * A label that rises above a control while you hover or focus it. `wide` wraps a longer explanation.
 * Touch screens have no hover, so there the label stays away and `caption`, a word or two, sits under the control.
 */
export function Tip({
  label,
  caption,
  className = "",
  wide = false,
  align = "center",
  children,
}: {
  label: string;
  caption?: string;
  className?: string;
  wide?: boolean;
  align?: "center" | "right";
  children: React.ReactNode;
}) {
  const pos = align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span
      className={`group/tip relative inline-flex ${
        caption ? "flex-col items-center [@media(hover:none)]:w-15" : ""
      } ${className}`}
    >
      {children}
      {caption && (
        <span
          aria-hidden
          className="mt-1.5 hidden text-center text-[11px] leading-tight font-medium whitespace-nowrap text-(--poster-ink) group-has-[:disabled]/tip:opacity-40 [@media(hover:none)]:block"
        >
          {caption}
        </span>
      )}
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full [@media(hover:none)]:hidden z-20 mb-2 translate-y-1 scale-95 rounded-md bg-black/85 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 group-hover/tip:translate-y-0 group-hover/tip:scale-100 group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:scale-100 group-has-[:focus-visible]/tip:opacity-100 ${pos} ${
          wide ? "w-56 text-center leading-snug whitespace-normal" : "whitespace-nowrap"
        }`}
      >
        {label}
        <span
          className={`absolute top-full border-4 border-transparent border-t-black/85 ${
            align === "right" ? "right-3" : "left-1/2 -translate-x-1/2"
          }`}
        />
      </span>
    </span>
  );
}
