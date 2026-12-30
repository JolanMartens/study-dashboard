"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, QrCode } from "lucide-react";
import { APP_BLOCKERS, BREAK_QR_PATH, BREAK_QR_SIZE, BREAK_QR_URL } from "@/lib/appBlockers";
import { t } from "@/lib/i18n";
import { Modal } from "../ui";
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

function BreakQrModal({ onClose }: { onClose: () => void }) {
  const quiet = 4; // the white edge a scanner needs
  const size = BREAK_QR_SIZE + quiet * 2;
  return (
    <Modal title={t("Unlock your apps")} onClose={onClose} width={380}>
      {/* Always black on white, in every theme, or phones can't read it. */}
      <svg
        viewBox={`${-quiet} ${-quiet} ${size} ${size}`}
        className="mx-auto block w-full max-w-60 rounded-xl border border-line bg-white"
        shapeRendering="crispEdges"
        role="img"
        aria-label={t("QR code to {url}", { url: BREAK_QR_URL })}
      >
        <path d={BREAK_QR_PATH} stroke="#000" strokeWidth={1} fill="none" />
      </svg>
      <p className="mt-4 text-sm">{t("Scan this with your app blocker to use your apps during your break.")}</p>
      <p className="mt-1 text-sm text-muted">
        {t("The code never changes, so you only have to add it to your app blocker once.")}
      </p>
      <div className="mt-4 mb-1 text-xs font-medium text-muted">{t("Works with")}</div>
      <ul className="divide-y divide-line rounded-lg border border-line text-sm">
        {APP_BLOCKERS.map((a) => {
          const row = (
            <>
              <span className="font-medium">{a.name}</span>
              <span className="text-xs text-muted">{a.platform}</span>
              {a.url ? (
                <ExternalLink size={14} className="ml-auto shrink-0 text-muted" />
              ) : (
                <span className="ml-auto text-xs text-muted">{t("In closed testing")}</span>
              )}
            </>
          );
          return (
            <li key={a.name}>
              {a.url ? (
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-3 py-2.5 hover:bg-hover"
                >
                  {row}
                </a>
              ) : (
                <div className="flex items-center gap-2 px-3 py-2.5">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
