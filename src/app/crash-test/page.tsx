"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Crashes on purpose, to see what the error page looks like (src/components/dough/ErrorPage.tsx). */
export default function CrashTest() {
  // Not while the site is being built, only in the browser
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  if (inBrowser) throw new Error("This is only a test. Nothing is broken.");
  return null;
}
