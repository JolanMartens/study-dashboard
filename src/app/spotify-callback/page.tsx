"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { finishSpotifySignIn } from "@/lib/spotify";

/** Spotify sends you here after signing in. We finish the sign-in and take you back to where you were. */
export default function SpotifyCallback() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [back, setBack] = useState("/");
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    finishSpotifySignIn(window.location.search)
      .then((r) => {
        setBack(r.back);
        if (r.error) setError(r.error);
        else router.replace(r.back);
      })
      .catch(() => setError("Couldn't reach Spotify. Check your connection and try again."));
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-6 text-center">
        {error ? (
          <>
            <p className="mb-1 font-semibold">Spotify didn&apos;t connect</p>
            <p className="mb-4 text-sm text-muted">{error}</p>
            <button className="btn" onClick={() => router.replace(back)}>
              Back to the dashboard
            </button>
          </>
        ) : (
          <p className="text-sm text-muted">Connecting Spotify…</p>
        )}
      </div>
    </main>
  );
}
