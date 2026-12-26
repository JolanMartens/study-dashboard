import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { themeBootScript } from "@/lib/themes";
import { DataProvider } from "@/lib/data";
import { isConfigured, isDemo, useEmulator } from "@/lib/backend/env";
import { OfflineReady } from "@/components/OfflineReady";
import { SetupNotice } from "@/components/SetupNotice";
import "./globals.css";

export const metadata: Metadata = {
  title: "studydough",
  description: "Tasks, courses and progress in one place",
  // The card you see when you send someone the link. The picture is opengraph-image.png in this folder.
  openGraph: {
    type: "website",
    siteName: "studydough",
    title: "studydough",
    description: "Tasks, courses and progress in one place",
  },
  twitter: { card: "summary_large_image" },
  // "Add to Home Screen" on iPhone opens it like an app, without the Safari bars
  appleWebApp: { capable: true, title: "studydough", statusBarStyle: "default" },
};

// viewportFit "cover" lets the bottom tab bar sit above the iPhone home indicator (safe-area insets).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Android: the page gets shorter when the keyboard opens, so bottom sheets stay above it (iPhones: see --kb).
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      data-mode="light"
      suppressHydrationWarning
      data-font="default"
      className="h-full"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {/* Open the connections to Firebase while the page's code is still downloading, so loading your
            data doesn't have to wait for that handshake. */}
        {isConfigured && !isDemo && !useEmulator && (
          <>
            <link rel="preconnect" href="https://firestore.googleapis.com" crossOrigin="anonymous" />
            <link rel="preconnect" href="https://securetoken.googleapis.com" crossOrigin="anonymous" />
          </>
        )}
      </head>
      <body className="min-h-full font-sans">
        {isConfigured ? <DataProvider>{children}</DataProvider> : <SetupNotice />}
        <OfflineReady />
        {/* Vercel Web Analytics (page views and visitors, no cookies) and Speed Insights (how fast pages load
            for real visitors). Turn them on under Analytics and Speed Insights in the Vercel project. */}
        <Suspense fallback={null}>
          <Analytics />
          <SpeedInsights />
        </Suspense>
      </body>
    </html>
  );
}
