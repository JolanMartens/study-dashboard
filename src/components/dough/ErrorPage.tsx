"use client";

import { useEffect } from "react";
import { useT } from "@/lib/useT";
import { ExplodedDough } from "./ExplodedDough";

/** When "Try again" was last pressed. Outside the component, because a new crash makes a new page. */
let lastTry = 0;

/**
 * Shown when a page crashes. This is loaded along with the app instead of on demand: a file that can't be loaded
 * is one of the reasons to end up here.
 */
export function ErrorPage({ error, retry }: { error: unknown; retry?: () => void }) {
  const t = useT();
  useEffect(() => console.error(error), [error]);

  const tryAgain = () => {
    const missingFile = error instanceof Error && /chunk/i.test(`${error.name} ${error.message}`);
    const justTried = Date.now() - lastTry < 60_000;
    lastTry = Date.now();
    // Drawing the page again keeps your timer running. When that doesn't help, load everything fresh.
    if (retry && !missingFile && !justTried) retry();
    else window.location.reload();
  };

  const details = error instanceof Error ? error.message : String(error ?? "");
  return (
    <main className="dough-error flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-center px-5 py-10 text-center">
      <ExplodedDough>
        <h1 className="page-title text-2xl font-bold sm:text-3xl">{t("Oops, the dough exploded.")}</h1>
        <p className="mt-2 max-w-md text-balance text-muted">
          {t("Something went wrong. Don't worry, everything you saved is still there.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button className="btn btn-primary" onClick={tryAgain}>
            {t("Try again")}
          </button>
          {/* A normal link: loads the app fresh instead of going on with what crashed */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="btn" href="/">
            {t("Back to studydough")}
          </a>
        </div>
        {details && (
          <details className="mt-5 max-w-md text-xs text-muted">
            <summary className="cursor-pointer">{t("What went wrong?")}</summary>
            <p className="mt-1 select-text break-words font-mono">{details}</p>
          </details>
        )}
      </ExplodedDough>
    </main>
  );
}
