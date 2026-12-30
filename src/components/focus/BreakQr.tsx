"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, QrCode } from "lucide-react";
import { APP_BLOCKERS, BREAK_QR_DOTS, BREAK_QR_SIZE, BREAK_QR_URL } from "@/lib/appBlockers";
import { useData } from "@/lib/data";
import { t } from "@/lib/i18n";
import { onSharedChange, writeShared } from "@/lib/tabStore";
import { useIsPhone } from "@/lib/useIsPhone";
import { Modal } from "../ui";
import { KairosRow } from "./KairosTest";
import { useTimer } from "./TimerProvider";

/**
 * A small QR button that's only there while you're on a break (your own, or the timer's). It opens a code to scan
 * with an app blocker, so your apps unlock for the break. The popup stays open when the break ends meanwhile.
 */
export function BreakQrButton({ className = "" }: { className?: string }) {
  const { mode, state, flow } = useTimer();
  const [open, setOpen] = useState(false);
  const onBreak = flow.away || (mode === "pomodoro" && state.phase !== "focus");
  return (
    <>
      {onBreak && (
        <button
          className={className}
          onClick={() => setOpen(true)}
          title={t("QR code for your app blocker")}
          aria-label={t("QR code for your app blocker")}
        >
          <QrCode size={15} />
        </button>
      )}
      {/* On the page itself: inside a timer card it would end up behind other things. */}
      {open && createPortal(<BreakQrModal onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** Tells the other windows in this browser that you closed the popup. */
const CLOSED = "break-qr-closed";
/** A break that's older than this already started before we looked (you just opened the app). */
const FRESH_SECONDS = 30;

/**
 * Opens the code by itself when a break starts, when you stop studying and when you leave a study room, so you can't
 * forget to scan it. Only for people who said yes to that (the question in the popup, or Settings > Timer), and not on
 * a phone, which can't scan its own screen.
 */
export function AutoBreakQr() {
  const { mode, state, stopwatch, left, total, room, flow } = useTimer();
  const { profile } = useData();
  const isPhone = useIsPhone();
  const inRoom = !!room;
  const timerBreak = mode === "pomodoro" && state.phase !== "focus";
  const started =
    mode === "stopwatch"
      ? stopwatch.elapsed > 0 || stopwatch.running
      : state.phase === "focus" && (!!state.startedAt || (inRoom && (!!state.endsAt || left < total)));
  const now = { inRoom, timerBreak, away: flow.away, busy: started || flow.away };
  const [was, setWas] = useState(now);
  // Studied in this room: leaving one where nothing happened yet has nothing to unlock.
  const [used, setUsed] = useState(false);
  const [open, setOpen] = useState<"break" | "end" | null>(null);

  const usedNow = inRoom && (now.busy || timerBreak || state.round > 0);
  if (usedNow && !used) setUsed(true);
  if (!inRoom && used) setUsed(false);
  if ((Object.keys(now) as (keyof typeof now)[]).some((k) => now[k] !== was[k])) {
    setWas(now);
    const sameTimer = inRoom === was.inRoom;
    const breakStarts =
      sameTimer && ((timerBreak && !was.timerBreak) || (now.away && !was.away && flow.awaySeconds < FRESH_SECONDS));
    const ends = sameTimer ? was.busy && !now.busy && !timerBreak : was.inRoom && used;
    const ownScreen = isPhone && window.matchMedia("(hover: none)").matches;
    if (profile?.break_qr_auto && !ownScreen && (breakStarts || ends)) setOpen(breakStarts ? "break" : "end");
  }

  useEffect(() => onSharedChange([CLOSED], () => setOpen(null)), []);
  const close = useCallback(() => {
    writeShared(CLOSED, Date.now());
    setOpen(null);
  }, []);
  return open && createPortal(<BreakQrModal ended={open === "end"} onClose={close} />, document.body);
}

/** Dark chocolate, like the chips in the logo. */
const QR_DARK = "#3b2219";

function BreakQrModal({ ended = false, onClose }: { ended?: boolean; onClose: () => void }) {
  const quiet = 4; // the white edge a scanner needs
  const size = BREAK_QR_SIZE + quiet * 2;
  const middle = BREAK_QR_SIZE / 2;
  return (
    <Modal title={t("Unlock your apps")} onClose={onClose} width={380} top>
      {/* Always dark on white, in every theme, or phones can't read it. */}
      <svg
        viewBox={`${-quiet} ${-quiet} ${size} ${size}`}
        className="mx-auto block w-full max-w-64 rounded-xl border border-line bg-white"
        role="img"
        aria-label={t("QR code to {url}", { url: BREAK_QR_URL })}
      >
        <path d={BREAK_QR_DOTS} stroke={QR_DARK} strokeWidth={0.92} strokeLinecap="round" fill="none" />
        {[
          [0, 0],
          [BREAK_QR_SIZE - 7, 0],
          [0, BREAK_QR_SIZE - 7],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={2} fill="none" stroke={QR_DARK} strokeWidth={1} />
            <rect x={x + 2} y={y + 2} width={3} height={3} rx={1} fill="#a85a1c" />
          </g>
        ))}
        <image href="/brand/mark.png" x={middle - 4} y={middle - 3.2} width={8} height={6.4} />
      </svg>
      <p className="mt-4 text-sm">
        {ended
          ? t("Done studying? Scan this with your app blocker to use your apps again.")
          : t("Scan this with your app blocker to use your apps during your break.")}
      </p>
      <p className="mt-1 text-sm text-muted">
        {t("The code never changes, so you only have to add it to your app blocker once.")}
      </p>
      <AskAuto />
      <div className="mt-4 mb-1 text-xs font-medium text-muted">{t("Works with")}</div>
      <ul className="divide-y divide-line rounded-lg border border-line text-sm">
        {APP_BLOCKERS.map((a) => (
          <li key={a.name}>
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3 py-2.5 hover:bg-hover"
            >
              <span className="font-medium">{a.name}</span>
              <span className="text-xs text-muted">{a.platform}</span>
              <ExternalLink size={14} className="ml-auto shrink-0 text-muted" />
            </a>
          </li>
        ))}
        <li>
          <KairosRow />
        </li>
      </ul>
    </Modal>
  );
}

/** Asks once if the popup should open by itself. After that it's a line that says so, with a way to turn it off. */
function AskAuto() {
  const { profile, setProfile } = useData();
  const auto = profile?.break_qr_auto;
  if (!profile || auto === false) return null;
  if (auto)
    return (
      <p className="mt-3 text-xs text-muted">
        {t("Opens by itself on a break and when you stop.")}{" "}
        <button className="text-accent hover:underline" onClick={() => setProfile({ break_qr_auto: false })}>
          {t("Turn off")}
        </button>
      </p>
    );
  return (
    <div className="mt-4 rounded-lg bg-hover p-3 text-sm">
      <p className="font-medium">{t("Show this automatically?")}</p>
      <p className="mt-0.5 text-xs text-muted">
        {t(
          "It then opens on every break, when you stop studying and when you leave a study room. On a computer or tablet, not on your phone. Change it in Settings › Timer.",
        )}
      </p>
      <div className="mt-2.5 flex gap-2">
        <button className="btn btn-primary" onClick={() => setProfile({ break_qr_auto: true })}>
          {t("Yes, show it")}
        </button>
        <button className="btn" onClick={() => setProfile({ break_qr_auto: false })}>
          {t("No thanks")}
        </button>
      </div>
    </div>
  );
}
