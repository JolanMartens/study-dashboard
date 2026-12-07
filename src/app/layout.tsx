import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { themeBootScript } from "@/lib/themes";
import { DataProvider } from "@/lib/data";
import { isConfigured } from "@/lib/backend/env";
import { SetupNotice } from "@/components/SetupNotice";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Study Dashboard",
  description: "Tasks, courses and progress in one place",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      data-mode="light"
      suppressHydrationWarning
      className={`${geistSans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full font-sans">
        {isConfigured ? <DataProvider>{children}</DataProvider> : <SetupNotice />}
      </body>
    </html>
  );
}
