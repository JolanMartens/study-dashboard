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
export const OWNER = process.env.NEXT_PUBLIC_PRIVACY_OWNER || "Jolan Martens";
/** Support and privacy email. */
export const CONTACT = process.env.NEXT_PUBLIC_PRIVACY_CONTACT || "";
/** "Buy me a coffee" / Ko-fi page. Hidden when empty. */
export const DONATE_URL = process.env.NEXT_PUBLIC_DONATE_URL || "https://buymeacoffee.com/jolanmartens";
/** Feedback form (for example a Google Form). Falls back to email when empty. */
export const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL || (CONTACT ? `mailto:${CONTACT}?subject=studydough%20feedback` : "");

export const SITE_DESCRIPTION =
  "A free study planner for students: courses and chapters, an exam planner that fills your days, a focus timer, study stats and study rooms with friends.";

/**
 * Short links people can send each other: /f/<friend code>, /r/<room code>, /c/<course share code>.
 * next.config.ts turns them into the right page (friends or courses) with the code filled in. Built from the
 * address you're on, so links made on a preview deployment point to that preview.
 */
export function inviteLink(kind: "f" | "r" | "c", code: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL;
  return `${origin}/${kind}/${encodeURIComponent(code)}`;
}

/** Reads (and removes from the address bar) a ?key=value an invite link brought along. */
export function takeParam(key: string): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const v = url.searchParams.get(key);
  if (v === null) return null;
  url.searchParams.delete(key);
  window.history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
  return v;
}
