/*
 * Where the site lives and the links shown on public pages. All set through environment variables (see
 * .env.example), so buying a domain later is one change in Vercel, not a code change.
 */
const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL; // set by Vercel on the server at build time

/** The public address of the site, without a trailing slash. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (vercelProd ? `https://${vercelProd}` : "") ||
  "http://localhost:3000"
).replace(/\/$/, "");

/** The address without https://, for printing on images and PDFs. */
export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");

/** Your name, shown on the about section and the privacy policy. */
export const OWNER = process.env.NEXT_PUBLIC_PRIVACY_OWNER || "";
/** Support and privacy email. */
export const CONTACT = process.env.NEXT_PUBLIC_PRIVACY_CONTACT || "";
/** "Buy me a coffee" / Ko-fi page. Hidden when empty. */
export const DONATE_URL = process.env.NEXT_PUBLIC_DONATE_URL || "";
/** Feedback form (for example a Google Form). Falls back to email when empty. */
export const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL || (CONTACT ? `mailto:${CONTACT}?subject=studydough%20feedback` : "");

export const SITE_DESCRIPTION =
  "A free study planner for students: courses and chapters, an exam planner that fills your days, a focus timer, study stats and study rooms with friends.";
