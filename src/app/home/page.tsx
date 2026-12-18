import type { Metadata } from "next";
import { SITE_DESCRIPTION } from "@/lib/site";
import { Landing } from "@/components/landing/Landing";

// The front page as its own static address (what search engines index). Signed-out visitors of "/" see the
// same page there; signed-in people get their dashboard.
export const metadata: Metadata = {
  title: { absolute: "studydough: free study planner and exam planner for students" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return <Landing />;
}
