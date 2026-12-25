"use client";

import { useEffect } from "react";

/**
 * Starts the service worker for everyone, so the offline page (src/app/offline) is on the device before it's needed.
 * Waits until the page has loaded, and leaves development alone.
 */
export function OfflineReady() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Blocked in some private windows; then there's just no offline page
    const start = () => void navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  return null;
}
