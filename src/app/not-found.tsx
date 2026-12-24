import type { Metadata } from "next";
import { NotFoundPage } from "@/components/notfound/NotFoundPage";

export const metadata: Metadata = {
  title: "Page not found · studydough",
};

/** Every address that doesn't exist. Also shown to people who aren't signed in. */
export default function NotFound() {
  return <NotFoundPage />;
}
