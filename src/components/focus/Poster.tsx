"use client";

/**
 * The colored poster around a timer: a white ring with the time (or the break clock) and the controls. It shows
 * whatever useTimer() gives: your own timer, or the room's while you're in a study room.
 */
import { Coffee, Pause, Play, SkipForward, Square, Trash2 } from "lucide-react";
import { askConfirm } from "../Dialogs";
import { PHASE_LABEL, formatHM, useTimer } from "./TimerProvider";
import { clock } from "./clock";
import { t } from "@/lib/i18n";

/** A round see-through button on the poster. */
export const POSTER_BTN =
  "flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition hover:bg-white/30 disabled:opacity-40";

/** Its color follows the state: accent while you study, green on a break. The controls go in as children. */
export function Poster({ big = false, children }: { big?: boolean; children: React.ReactNode }) {
  const { mode, stopwatch, state, running, rounds, room, flow } = useTimer();
  const free = mode === "stopwatch";
  const on = free ? stopwatch.running : running;
  const resting = flow.away || (!free && state.phase !== "focus");
  const hours = free ? Math.floor(stopwatch.elapsed / 3600) : 0;
  // A Pomodoro that hasn't started yet isn't "paused".
  const paused = !on && !flow.away && (free ? stopwatch.elapsed > 0 : !!room || !!state.startedAt);
  const round = room ? String(state.round + 1) : `${(state.round % rounds) + 1}/${rounds}`;
  return (
    <div
      className={`relative isolate flex flex-col overflow-hidden text-white transition-colors duration-700 ${
        big ? "rounded-3xl p-6 sm:p-8" : "rounded-2xl p-5"
      }`}
      style={{ background: resting ? "var(--st-ready)" : "var(--accent)" }}
    >
      <div className={`absolute -top-16 -right-16 -z-10 rounded-full bg-white/10 ${big ? "h-80 w-80" : "h-48 w-48"}`} />
      <div
        className={`absolute -bottom-20 -left-10 -z-10 rounded-full bg-black/10 ${big ? "h-96 w-96" : "h-56 w-56"}`}
      />
      <div className="flex items-center justify-between gap-3 text-sm font-semibold tracking-[0.2em] uppercase">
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
          {paused && t(" · paused")}
        </span>
        {!flow.away && hours > 0 && (
          <span className="flex gap-1" title={t("{n} full hours", { n: hours })}>
            {Array.from({ length: Math.min(hours, 8) }, (_, i) => (
              <span key={i} className="h-2.5 w-2.5 rounded-full bg-white" />
            ))}
          </span>
        )}
      </div>
      {/* The ring and the break clock sit on top of each other and hand over with a slide and fade. */}
      <div className={`relative grid place-items-center ${big ? "my-8 flex-1" : "my-3"}`}>
        <div
          className={`poster-face col-start-1 row-start-1 flex w-full justify-center ${flow.away ? "" : "poster-face-on"}`}
        >
          <PosterRing big={big} />
        </div>
        <div
          className={`poster-face poster-face-break col-start-1 row-start-1 self-end justify-self-start ${
            flow.away ? "poster-face-on" : ""
          }`}
          aria-hidden={!flow.away}
        >
          <div className="leading-[0.85] font-black tracking-tighter tabular-nums">
            <Coffee size={big ? 84 : 52} className="poster-cup" />
            <div className={big ? "mt-4 text-7xl sm:text-8xl" : "mt-2 text-6xl"}>{clock(flow.awaySeconds)}</div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/** The controls for your own timer. */
export function SoloButtons() {
  const { mode, stopwatch, state, running, toggle, skip, stop, reset, flow } = useTimer();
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
    <div className="flex flex-wrap gap-2">
      <Tip label={on ? t("Pause") : started ? t("Resume") : t("Start")}>
        <button
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow transition active:scale-95"
          onClick={toggle}
          aria-label={on ? t("Pause") : started ? t("Resume") : t("Start")}
        >
          {on ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
        </button>
      </Tip>
      {onBreakPhase ? (
        <Tip label={t("Back to focus")}>
          <button className={POSTER_BTN} onClick={skip} aria-label={t("Back to focus")}>
            <SkipForward size={18} />
          </button>
        </Tip>
      ) : (
        <>
          <Tip label={flow.away ? t("I'm back") : t("Take a break")}>
            <button
              className={`${POSTER_BTN} ${flow.away ? "bg-white! text-black" : ""}`}
              onClick={() => flow.setAway(!flow.away)}
              disabled={!started}
              aria-label={flow.away ? t("I'm back") : t("Take a break")}
            >
              <Coffee size={18} />
            </button>
          </Tip>
          <Tip label={t("Stop & save")}>
            <button className={POSTER_BTN} onClick={stop} disabled={!started} aria-label={t("Stop & save")}>
              <Square size={16} />
            </button>
          </Tip>
          <Tip label={t("Throw this time away")} className="ml-auto">
            <button className={POSTER_BTN} onClick={discard} disabled={!started} aria-label={t("Throw this time away")}>
              <Trash2 size={17} />
            </button>
          </Tip>
        </>
      )}
    </div>
  );
}

/** The time in a white ring: the free timer goes round once an hour; Pomodoro shows the phase. */
function PosterRing({ big }: { big: boolean }) {
  const { mode, stopwatch, left, total } = useTimer();
  const free = mode === "stopwatch";
  const sec = free ? stopwatch.elapsed : left;
  const pct = free ? (sec % 3600) / 3600 : total ? 1 - left / total : 0;
  const size = 180;
  const stroke = big ? 8 : 10;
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
      className={`overflow-visible ${big ? "w-[min(100%,46vh)] max-w-[400px]" : "w-[180px] max-w-full"}`}
      role="img"
      aria-label={free ? t("{h} hours {m} minutes", { h, m }) : t("{mm}:{ss} left", { mm: m, ss: s })}
    >
      <circle cx={c} cy={c} r={R} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke="white"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .9s linear" }}
      />
      {pct > 0.01 && (
        <circle
          cx={c}
          cy={c - R}
          r={stroke * 0.85}
          fill="white"
          // Turned along with the arc, so it stays on the ring when the time jumps (back from another tab).
          style={{
            filter: "drop-shadow(0 0 8px rgba(255,255,255,.8))",
            transform: `rotate(${pct * 360}deg)`,
            transformOrigin: `${c}px ${c}px`,
            transition: "transform .9s linear",
          }}
        />
      )}
      <text
        x={c}
        y={c + (h ? 13 : 16) - (big ? 1.5 : 0)}
        textAnchor="middle"
        fill="white"
        fontWeight="900"
        fontSize={(h ? 38 : 46) - (big ? 5 : 0)}
        letterSpacing="-1.5"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {h
          ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
          : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`}
      </text>
    </svg>
  );
}

/** A label that rises above a control while you hover or focus it. `wide` wraps a longer explanation. */
export function Tip({
  label,
  className = "",
  wide = false,
  align = "center",
  children,
}: {
  label: string;
  className?: string;
  wide?: boolean;
  align?: "center" | "right";
  children: React.ReactNode;
}) {
  const pos = align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span className={`group/tip relative inline-flex ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-20 mb-2 translate-y-1 scale-95 rounded-md bg-black/85 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 group-hover/tip:translate-y-0 group-hover/tip:scale-100 group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:scale-100 group-has-[:focus-visible]/tip:opacity-100 ${pos} ${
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
