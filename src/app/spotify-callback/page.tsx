"use client";

/** Where Spotify sends you back after "Log in with Spotify" (see src/lib/spotify.ts). */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { finishSpotifyLogin } from "@/lib/spotify";
import { useT } from "@/lib/useT";

export default function SpotifyCallback() {
  const router = useRouter();
  const t = useT();
  const [err, setErr] = useState<"denied" | "failed" | null>(null);
  const ran = useRef(false);
  useEffect(() => {
    // Only once: the code from Spotify can be used one time.
    if (ran.current) return;
    ran.current = true;
    finishSpotifyLogin(new URLSearchParams(window.location.search))
      .then((back) => router.replace(back))
      .catch((e: Error) => setErr(e.message === "denied" ? "denied" : "failed"));
  }, [router]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted">
      {err ? (
        <>
          <p>
            {err === "denied"
              ? t("You didn't allow studydough to use your Spotify account.")
              : t("Logging in with Spotify didn't work. Try again from the Spotify widget.")}
          </p>
          <button className="btn" onClick={() => router.replace("/")}>
            {t("Back to studydough")}
          </button>
        </>
      ) : (
        <p>{t("Connecting your Spotify account…")}</p>
      )}
    </main>
  );
}
