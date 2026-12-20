import { createHash } from "node:crypto";
import type { NextConfig } from "next";

/**
 * Who may use the Spotify widget's "My Spotify account" mode: SPOTIFY_USERS on Vercel, email addresses
 * separated by commas (the same people as in the Spotify developer dashboard). Only their SHA-256 hashes
 * reach the browser, so the addresses themselves are never published. Empty: everyone.
 */
const spotifyUserHashes = (process.env.SPOTIFY_USERS ?? "")
  .split(/[,;\s]+/)
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)
  .map((e) => createHash("sha256").update(e).digest("hex"))
  .join(",");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // These switches are read at build time. Giving them a value when they're not set lets the build
  // drop the code behind them (the demo backend, the emulator hookup) from real deployments.
  env: {
    NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE ?? "",
    NEXT_PUBLIC_FIREBASE_EMULATOR: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR ?? "",
    NEXT_PUBLIC_SPOTIFY_USER_HASHES: spotifyUserHashes,
  },
  // The Social tab is now called Friends.
  async redirects() {
    return [{ source: "/social", destination: "/friends", permanent: true }];
  },
  partialPrefetching: true,
  turbopack: {
    // Firestore's in-browser regex engine, only used by Pipelines queries this app doesn't make.
    // See src/lib/stubs/re2js.ts.
    resolveAlias: {
      re2js: "./src/lib/stubs/re2js.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
