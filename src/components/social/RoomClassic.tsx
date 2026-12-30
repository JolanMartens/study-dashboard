"use client";

/**
 * The classic look of a study room (the gear > Design): a small ring next to the buttons, "Working on", chips with
 * who's here and your friends to invite. Only the look differs from RoomPoster, everything works the same.
 */
import { useState } from "react";
import { Check, Coffee, Copy, DoorOpen, EyeOff, Maximize2, Pause, Play, Send, SkipForward, Square } from "lucide-react";
import { useRoom } from "./Room";
import { RoomTaskPicker } from "./RoomTask";
import { PersonRow } from "./RoomPoster";
import { Face } from "./StudyRoomCard";
import { Popover } from "../ui";
import { PauseFace, PauseRipple } from "../focus/Paused";
import { useTimerPaused } from "../focus/TimerProvider";
import { BreakQrButton } from "../focus/BreakQr";
import { clock } from "../focus/clock";
import { useData } from "@/lib/data";
import type { PublicProfile } from "@/lib/backend";
import { t } from "@/lib/i18n";

/** The right side of the card's header (its name and the gear are the same in every design). */
export function ClassicHeader() {
  const r = useRoom();
  const [copied, setCopied] = useState(false);
  const room = r.room!;
  return (
    <>
      {r.mode !== "free" && (
        <span className="text-xs text-muted">
          {t("round {v}", { v: room.round + (room.phase === "focus" ? 1 : 0) })}
        </span>
      )}
      <div className="ml-auto flex items-center gap-1">
        <span className="text-xs text-muted">{t("Code")}</span>
        <code className="rounded bg-hover px-1.5 py-0.5 font-mono text-sm font-semibold tracking-wider">{r.code}</code>
        <button
          className="icon-btn"
          title={t("Copy the code")}
          onClick={() => {
            navigator.clipboard?.writeText(r.code!);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
        <button
          className="btn py-1 text-sm"
          onClick={() => r.leave()}
          title={t("Leave the room: your time so far is saved, and the timer keeps going for the others")}
        >
          <DoorOpen size={14} /> {t("Save & leave")}
        </button>
      </div>
    </>
  );
}

export function RoomClassic({
  friends,
  sharing,
  onBig,
}: {
  friends: PublicProfile[];
  sharing: boolean;
  onBig: () => void;
}) {
  const r = useRoom();
  const { profile, setProfile } = useData();
  const room = r.room!;
  const free = r.mode === "free";
  return (
    <>
      <div className="flex flex-wrap items-center gap-6">
        {free ? <RoomStopwatchRing /> : <RoomRing />}
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <RoomStatus />
          <Controls onBig={onBig} />
          <RoomTaskPicker />
          <HereNow />
        </div>
      </div>
      {friends.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
            <Send size={12} /> {t("Invite friends")}
          </div>
          {!sharing ? (
            <p className="text-xs text-muted">
              {t(
                'Turn on "Share my progress with friends" above to invite friends with one click. Or send them the code.',
              )}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {friends
                .filter((f) => !r.here.some((m) => m.uid === f.uid))
                .map((f) => {
                  const inv = profile?.room_invite?.code === r.code ? profile.room_invite : null;
                  const sent = !!inv?.to.includes(f.uid);
                  return (
                    <button
                      key={f.uid}
                      className={`flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs ${
                        sent ? "border-accent bg-hover" : "border-line hover:bg-hover"
                      }`}
                      title={sent ? t("Invited. Click to take the invite back") : t("Invite {name}", { name: f.name })}
                      onClick={() => {
                        const to = inv?.to ?? [];
                        setProfile({
                          room_invite: {
                            code: r.code!,
                            name: room.name,
                            to: sent ? to.filter((u) => u !== f.uid) : [...to, f.uid],
                          },
                        });
                      }}
                    >
                      <Face p={f} /> {f.name}
                      {sent ? (
                        <Check size={12} className="text-accent" />
                      ) : (
                        <span className="text-muted">{t("Invite")}</span>
                      )}
                    </button>
                  );
                })}
            </div>
          )}
          {sharing && (
            <p className="mt-2 text-xs text-muted">
              {t("They see the invite on their Friends page within a minute and can join with one click.")}
            </p>
          )}
        </div>
      )}
    </>
  );
}

/** "Focus" / "Break" / "Free timer" (and paused), with a line on what happens next. */
function RoomStatus() {
  const r = useRoom();
  const room = r.room!;
  const free = r.mode === "free";
  const paused = useTimerPaused();
  return (
    <div>
      <div
        className="mb-1 h-5 text-sm leading-5 font-semibold uppercase tracking-wide"
        style={{
          color: paused
            ? "var(--paused-fg)"
            : free
              ? "var(--accent)"
              : room.phase === "focus"
                ? "var(--st-todo-fg)"
                : "var(--st-ready-fg)",
        }}
      >
        {free ? t("Free timer") : room.phase === "focus" ? t("Focus") : t("Break")}
        {paused && t(" · paused")}
        {/* Your own break, on the same line, so nothing below moves. */}
        {r.away && (
          <span
            className="room-break-tag ml-2 inline-flex items-center gap-1 align-top leading-5 normal-case tracking-normal"
            style={{ color: "var(--st-ready-fg)" }}
            title={t("You're on a break. Your time isn't counted until you're back.")}
          >
            <Coffee size={13} className="shrink-0" /> {t("You're on a break")}
          </span>
        )}
        <BreakQrButton className="icon-btn -my-1 ml-1 inline-flex h-7 w-7 align-top" />
      </div>
      {free && r.running ? (
        <div className="mb-3" />
      ) : (
        <p className="mb-3 text-sm text-muted">
          {free
            ? r.elapsed
              ? t("Paused. Start again, or Stop to save the time.")
              : t("Press start when everyone is ready. It counts up until someone stops it.")
            : room.phase === "focus"
              ? r.running
                ? t("Heads down. The break starts by itself.")
                : t("Press start when everyone is ready.")
              : t("Stretch, drink some water. Focus waits for someone to press start.")}
        </p>
      )}
    </div>
  );
}

/** Start or pause, skip (Pomodoro) or stop for everyone (free timer), your own break, and focus mode. */
function Controls({ onBig }: { onBig: () => void }) {
  const r = useRoom();
  const paused = useTimerPaused();
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {r.running ? (
        <button className="btn" onClick={r.pause}>
          <Pause size={14} /> {t("Pause")}
        </button>
      ) : (
        <button className={`btn btn-primary ${paused ? "pause-nudge" : ""}`} onClick={r.start}>
          <Play size={14} /> {paused ? t("Resume") : t("Start")}
        </button>
      )}
      {r.mode === "free" ? (
        <button className="btn" onClick={r.stop} disabled={!r.elapsed} title={t("End the session for everyone")}>
          <Square size={13} /> {t("End for everyone")}
        </button>
      ) : (
        <button
          className="btn"
          onClick={r.skip}
          title={r.room!.phase === "focus" ? t("Skip to the break") : t("Back to focus")}
        >
          <SkipForward size={14} /> {t("Skip")}
        </button>
      )}
      <button
        className={`btn ${r.away ? "btn-primary" : ""}`}
        onClick={() => r.setAway(!r.away)}
        title={
          r.away
            ? t("End your break: your time counts again")
            : t(
                "Only for you: the room's timer keeps going for everyone, but your time isn't counted until you're back",
              )
        }
      >
        {r.away ? <Play size={14} /> : <Coffee size={14} />} {r.away ? t("I'm back") : t("My break")}
      </button>
      <button className="btn" onClick={onBig} title={t("Show the room timer big, on the whole screen")}>
        <Maximize2 size={14} /> {t("Focus mode")}
      </button>
    </div>
  );
}

/** Everyone in the room as chips. Click one for their full name and to add them as a friend. */
function HereNow() {
  const r = useRoom();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted">{t("In the room ({length})", { length: r.here.length })}</span>
      {r.here.map((m) => (
        <Popover
          key={m.uid}
          width={280}
          trigger={({ toggle, open }) => (
            <button
              className={`flex items-center gap-1.5 rounded-full bg-hover py-0.5 pr-2.5 pl-0.5 text-xs hover:brightness-95 ${
                m.away || m.idle ? "text-muted" : ""
              } ${open ? "ring-1 ring-accent" : ""}`}
              onClick={toggle}
              aria-expanded={open}
            >
              <span className={m.away || m.idle ? "opacity-50" : ""}>
                <Face p={m} />
              </span>
              {m.name}
              {m.away ? (
                <span className="flex items-center gap-0.5">
                  <Coffee size={11} /> {t("break")}
                </span>
              ) : (
                m.idle && (
                  <span className="flex items-center gap-0.5">
                    <EyeOff size={11} /> {t("not looking")}
                  </span>
                )
              )}
            </button>
          )}
        >
          {() => <PersonRow m={m} />}
        </Popover>
      ))}
    </div>
  );
}

/** A ring showing how much of the room's phase is done. */
function RoomRing({ size = 150, stroke = 10 }: { size?: number; stroke?: number }) {
  const { room, left, total, away, awaySeconds } = useRoom();
  const paused = useTimerPaused();
  const pct = total ? 1 - left / total : 0;
  const color = away
    ? "var(--muted)"
    : paused
      ? "var(--paused)"
      : room?.phase === "break"
        ? "var(--st-ready)"
        : "var(--st-todo)";
  const c = size / 2;
  const R = c - stroke / 2 - 1;
  const C = 2 * Math.PI * R;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={`shrink-0 overflow-visible ${away ? "room-away" : ""} ${paused ? "timer-paused" : ""}`}
      role="img"
      aria-label={
        away
          ? t("You're on a break") + " · " + t("{mm}:{ss} left", { mm: mm, ss: ss })
          : t("{mm}:{ss} left", { mm: mm, ss: ss }) + (paused ? t(" · paused") : "")
      }
    >
      {paused && <PauseRipple c={c} r={R} stroke={stroke} />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={color}
        className="timer-arc"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .6s ease" }}
      />
      <g className={`room-face ${away ? "" : "room-face-on"}`}>
        <text
          className="timer-time"
          x={c}
          y={c + size * 0.07}
          textAnchor="middle"
          fontSize={size * 0.2}
          fontWeight="700"
          fill="var(--text)"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {mm}:{ss}
        </text>
      </g>
      <PauseFace size={size} on={paused} />
      <BreakFace size={size} secs={awaySeconds} on={away} />
    </svg>
  );
}

/** The room's free timer: hours and minutes big, seconds small; the ring fills once per hour. */
function RoomStopwatchRing({ size = 150, stroke = 10 }: { size?: number; stroke?: number }) {
  const { elapsed: e, away, awaySeconds } = useRoom();
  const paused = useTimerPaused();
  const pct = (e % 3600) / 3600;
  const c = size / 2;
  const R = c - stroke / 2 - 1;
  const C = 2 * Math.PI * R;
  const h = Math.floor(e / 3600);
  const m = Math.floor((e % 3600) / 60);
  const sec = e % 60;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={`shrink-0 overflow-visible ${away ? "room-away" : ""} ${paused ? "timer-paused" : ""}`}
      role="img"
      aria-label={
        away
          ? t("You're on a break") + " · " + t("{h} hours {m} minutes", { h: h, m: m })
          : t("{h} hours {m} minutes", { h: h, m: m }) + (paused ? t(" · paused") : "")
      }
    >
      {paused && <PauseRipple c={c} r={R} stroke={stroke} />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke={away ? "var(--muted)" : paused ? "var(--paused)" : "var(--accent)"}
        className="timer-arc"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .5s linear, stroke .6s ease" }}
      />
      <g className={`room-face ${away ? "" : "room-face-on"}`}>
        <text
          className="timer-time"
          x={c}
          y={c + size * 0.06}
          textAnchor="middle"
          fontSize={size * (h >= 10 ? 0.15 : 0.17)}
          fontWeight="700"
          fill="var(--text)"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {h}:{String(m).padStart(2, "0")}:{String(sec).padStart(2, "0")}
        </text>
      </g>
      <PauseFace size={size} on={paused} />
      <BreakFace size={size} secs={awaySeconds} on={away} />
    </svg>
  );
}

/**
 * Inside a room ring while you're on your own break: a steaming cup and how long your break has been going.
 * The room's time slides away and this comes in (and back again when you return).
 */
function BreakFace({ size, secs, on }: { size: number; secs: number; on: boolean }) {
  const c = size / 2;
  const brk = clock(secs);
  // The cup: a 24-unit drawing scaled to the ring.
  const k = (size * 0.24) / 24;
  return (
    <g className={`room-face room-face-break ${on ? "room-face-on" : ""}`} aria-hidden>
      <g
        className="room-cup"
        transform={`translate(${c - 12 * k} ${c - size * 0.27}) scale(${k})`}
        fill="none"
        stroke="var(--st-ready-fg)"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="room-steam" d="M8 7c-1-1.2 1-2.2 0-3.6" />
        <path className="room-steam room-steam-2" d="M12 7c-1-1.2 1-2.2 0-3.6" />
        <path className="room-steam room-steam-3" d="M16 7c-1-1.2 1-2.2 0-3.6" />
        <path
          d="M4 10h14v5a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6z"
          fill="color-mix(in srgb, var(--st-ready) 25%, transparent)"
        />
        <path d="M18 12h1.5a2.5 2.5 0 0 1 0 5H18" />
      </g>
      <text
        x={c}
        y={c + size * 0.13}
        textAnchor="middle"
        fontSize={size * 0.15}
        fontWeight="700"
        fill="var(--st-ready-fg)"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {brk}
      </text>
      <text
        x={c}
        y={c + size * 0.24}
        textAnchor="middle"
        fontSize={size * 0.065}
        fontWeight="600"
        fill="var(--muted)"
        letterSpacing="0.08em"
      >
        {t("ON A BREAK")}
      </text>
    </g>
  );
}
