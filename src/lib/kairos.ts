import type { PushSub } from "./types";

/*
 * Signing up for the closed test of the Kairos app. Someone leaves an email address in the break popup
 * (components/focus/BreakQr.tsx), you add it to the testers in the Play Console and send the install link from
 * /kairos. scripts/notify/kairos.mjs then sends the push notification.
 */

const PACKAGE = "com.jolan.kairos";
/** Where a tester accepts to join the closed test (first), and the store page that works for them after that. */
export const KAIROS_JOIN_URL = `https://play.google.com/apps/testing/${PACKAGE}`;
export const KAIROS_STORE_URL = `https://play.google.com/store/apps/details?id=${PACKAGE}`;

/** Your own sign-up: kairos_testers/{uid}. Only you and the site's owner can read it. */
export interface KairosTest {
  email: string;
  /** When you signed up (ms). */
  at: number;
  /** "invited" once you're a tester on Google Play and the link was sent. */
  status: "waiting" | "invited";
  /** Where to join the test and install the app. */
  link: string | null;
}

/** Someone's sign-up, as the owner sees it on /kairos. */
export interface KairosTester extends KairosTest {
  uid: string;
  /** The notification: still to send, sent, or not possible because they have none turned on. */
  push: "due" | "sent" | "none" | null;
}

export const isEmail = (s: string) => /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/.test(s) && s.length <= 200;

/** Only a real Google Play link: this goes to everyone who signed up. */
export function isPlayLink(s: string | null | undefined): s is string {
  try {
    const u = new URL(s ?? "");
    return u.protocol === "https:" && u.hostname === "play.google.com";
  } catch {
    return false;
  }
}

/**
 * What to save in the profile when you turn on notifications just for Kairos. If you had none yet, the morning
 * overview and the reminders stay off: you didn't ask for those.
 */
export function kairosPush(subs: PushSub[], sub: PushSub) {
  return {
    push_subs: [...subs.filter((s) => s.endpoint !== sub.endpoint), sub],
    ...(subs.length ? {} : { push_on: false, notify_morning: false, notify_due: false }),
  };
}
