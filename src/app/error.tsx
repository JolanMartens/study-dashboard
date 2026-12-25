"use client";

import { ErrorPage } from "@/components/dough/ErrorPage";

/** A crash outside the app's pages: signing in, the top bar, the timer. */
export default function RootError(props: { error: unknown; retry: () => void }) {
  return <ErrorPage {...props} />;
}
