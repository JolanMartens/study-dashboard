import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { themeBootScript } from "@/lib/themes";
import { DataProvider } from "@/lib/data";
import { isConfigured, isDemo, useEmulator } from "@/lib/backend/env";
import { SetupNotice } from "@/components/SetupNotice";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "studydough: free study planner for students", template: "%s · studydough" },
  description: SITE_DESCRIPTION,
  applicationName: "studydough",
  keywords: ["study planner", "exam planner", "studieplanner", "examenplanning", "focus timer", "pomodoro", "student", "studeren", "blokken"],
  openGraph: {
    type: "website",
    siteName: "studydough",
    title: "studydough: free study planner for students",
    description: SITE_DESCRIPTION,
    url: "/",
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
        {/* Tells Google the site's name ("studydough", not the host), shown above the link in search results. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "studydough",
              alternateName: ["Studydough", "study dough"],
              url: `${SITE_URL}/`,
            }),
          }}
        />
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
