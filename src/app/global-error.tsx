"use client";

import { useLayoutEffect } from "react";
import { ErrorPage } from "@/components/dough/ErrorPage";
import { applyFont, applyTheme } from "@/lib/themes";
import "./globals.css";

/** The last resort, when the layout around everything crashes. It replaces the whole document. */
export default function GlobalError({ error }: { error: unknown }) {
  useLayoutEffect(() => {
    try {
      applyTheme(localStorage.getItem("theme") ?? "light");
      applyFont(localStorage.getItem("font") ?? "default");
    } catch {
      // No storage: the light theme below
    }
  }, []);
  return (
    <html lang="en" data-theme="light" data-mode="light" data-font="default" suppressHydrationWarning>
      <body className="font-sans">
        <title>studydough</title>
        <ErrorPage error={error} />
      </body>
    </html>
  );
}
