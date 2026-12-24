"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useT } from "@/lib/useT";

// Next sends not-found.tsx along with every page, so the animation is its own chunk that only loads on a 404.
const RollingDough = dynamic(() => import("./RollingDough").then((m) => m.RollingDough));

export function NotFoundPage() {
  const t = useT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-bg px-5 py-10 text-center">
      <h1 className="sr-only">{t("404: page not found")}</h1>
      <RollingDough label={t("Drop a chocolate chip")} />
      <p className="page-title mt-8 text-2xl font-bold sm:text-3xl">{t("Oops, this page got eaten.")}</p>
      <p className="mt-2 max-w-md text-balance text-muted">
        {t("The link is half-baked, or the page isn't here anymore.")}
      </p>
      <Link href="/" className="btn btn-primary mt-6">
        {t("Back to studydough")}
      </Link>
    </main>
  );
}
