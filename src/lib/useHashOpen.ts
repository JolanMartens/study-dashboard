"use client";

import { useEffect } from "react";

/**
 * Opens a page's own settings when the link ends in #<id>, like /day#settings from the Settings page.
 * `open` runs once after the page has drawn; the #… is then removed so a reload doesn't open it again.
 */
export function useHashOpen(id: string, open: () => void) {
  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== `#${id}`) return;
    const t = setTimeout(() => {
      open();
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}

/** Clicks the button marked data-hash-open="<id>" (for menus that open themselves on click). */
export const clickHashTarget = (id: string) =>
  (document.querySelector(`[data-hash-open="${id}"]`) as HTMLElement | null)?.click();
