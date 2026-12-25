"use client";

import { ErrorPage } from "@/components/dough/ErrorPage";

/** A crash in one page of the app. The top bar and a running timer stay. */
export default function PageError(props: { error: unknown; retry: () => void }) {
  return <ErrorPage {...props} />;
}
