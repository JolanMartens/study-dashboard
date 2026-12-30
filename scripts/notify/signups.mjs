/**
 * Posts a message in a private Discord channel when someone new joins, or signs up for the Kairos test. The Notifications Action
 * (.github/workflows/notifications.yml) runs this every 5 minutes. No new users: it sends nothing.
 *
 * The newest account and sign-up it told you about are kept in push_state/_signups (the app can't read or write that), so
 * every new user is reported once, also when a run is late or Discord was down.
 *
 * Only numbers go to Discord, never names or email addresses. This repository is public and so are its
 * Action logs, so don't log the numbers (or anything about users) here either.
 *
 * Needs these environment variables (GitHub secrets):
 *   FIREBASE_SERVICE_ACCOUNT  the JSON key of a Firebase service account (Project settings › Service accounts)
 *   DISCORD_WEBHOOK_URL       the webhook of the channel (Discord: Edit channel › Integrations › Webhooks)
 * Optional: TEST=1 (only post a test message with the total; used by .github/workflows/signups.yml).
 */
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const WEBHOOK = process.env.DISCORD_WEBHOOK_URL;
const TEST = process.env.TEST === "1";
/** The very first run has nothing to compare with: it reports who joined in the last 2 days. */
const FIRST_RUN_MS = 48 * 3600 * 1000;

if (!process.env.FIREBASE_SERVICE_ACCOUNT || !WEBHOOK) {
  console.log(
    "FIREBASE_SERVICE_ACCOUNT or DISCORD_WEBHOOK_URL isn't set: nothing to do. See README › New users on Discord.",
  );
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });

/** When every account was made (milliseconds). */
async function signupTimes() {
  const times = [];
  let token;
  do {
    const page = await getAuth().listUsers(1000, token);
    for (const u of page.users) times.push(Date.parse(u.metadata.creationTime));
    token = page.pageToken;
  } while (token);
  return times;
}

async function post(content) {
  const res = await fetch(WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "studydough", content, allowed_mentions: { parse: [] } }),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}. Is DISCORD_WEBHOOK_URL still right?`);
  console.log("Sent.");
}

/** New sign-ups for the Kairos test (see /kairos on the site). */
async function kairos(stateRef, last) {
  const snap = await getFirestore().collection("kairos_testers").where("at", ">", Timestamp.fromMillis(last)).get();
  if (snap.empty) return;
  const n = snap.size;
  await post(
    `**${n === 1 ? "Someone wants" : `${n} people want`} to test Kairos** 📱\n<https://studydough.vercel.app/kairos>`,
  );
  // Rounded up: a stored time is more precise than milliseconds, and would count as new again.
  await stateRef.set({ kairos: Math.max(...snap.docs.map((d) => d.get("at").toMillis())) + 1 }, { merge: true });
}

async function run() {
  const times = await signupTimes();
  if (TEST) {
    await post(`**Test: new user messages work**\n${times.length} in total`);
    return;
  }

  const stateRef = getFirestore().doc("push_state/_signups");
  const state = await stateRef.get();
  await kairos(stateRef, state.get("kairos") ?? Date.now() - FIRST_RUN_MS);
  const last = state.get("last") ?? Date.now() - FIRST_RUN_MS;
  const fresh = times.filter((t) => t > last);
  if (!fresh.length) {
    console.log("Nothing to send.");
    return;
  }
  const title = fresh.length === 1 ? "A new user joined" : `${fresh.length} new users joined`;
  await post(`**${title}** 🎉\n${times.length} in total`);
  // Only after Discord took it: if posting fails, the next run tries again.
  await stateRef.set({ last: Math.max(...fresh) }, { merge: true });
}

await run();
