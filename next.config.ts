import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // These switches are read at build time. Giving them a value when they're not set lets the build
  // drop the code behind them (the demo backend, the emulator hookup) from real deployments.
  env: {
    NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE ?? "",
    NEXT_PUBLIC_FIREBASE_EMULATOR: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR ?? "",
    // The site's address for links on images, PDFs and invite links (see src/lib/site.ts).
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""),
  },
  // The Social tab is now called Friends.
  async redirects() {
    return [
      { source: "/social", destination: "/friends", permanent: true },
      // Invite links (see inviteLink in src/lib/site.ts).
      { source: "/f/:code", destination: "/friends?add=:code", permanent: false },
      { source: "/r/:code", destination: "/friends?room=:code", permanent: false },
      { source: "/c/:code", destination: "/courses?import=:code", permanent: false },
    ];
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
