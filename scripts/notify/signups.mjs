/**
 * Posts yesterday's number of new users to a private Discord channel. A GitHub Action
 * (.github/workflows/signups.yml) runs this every morning. Days without new users send nothing.
 *
 * Only numbers go to Discord, never names or email addresses. This repository is public and so are its
 * Action logs, so don't log the numbers (or anything about users) here either.
 *
 * Needs these environment variables (GitHub secrets):
 *   FIREBASE_SERVICE_ACCOUNT  the JSON key of a Firebase service account (Project settings › Service accounts)
 *   DISCORD_WEBHOOK_URL       the webhook of the channel (Discord: Edit channel › Integrations › Webhooks)
 * Optional: ALWAYS_SEND=1 (also post when nobody signed up; used when you start the Action by hand).
 */
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const WEBHOOK = process.env.DISCORD_WEBHOOK_URL;
const ALWAYS = process.env.ALWAYS_SEND === "1";

if (!process.env.FIREBASE_SERVICE_ACCOUNT || !WEBHOOK) {
  console.log(
    "FIREBASE_SERVICE_ACCOUNT or DISCORD_WEBHOOK_URL isn't set: nothing to do. See README › Daily new users on Discord.",
  );
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Brussels",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** The Belgian calendar day ("YYYY-MM-DD") of a moment. */
const dayOf = (date) => dayFormat.format(date);

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The day every account was made. */
async function signupDays() {
  const days = [];
  let token;
  do {
    const page = await getAuth().listUsers(1000, token);
    for (const u of page.users) days.push(dayOf(new Date(u.metadata.creationTime)));
    token = page.pageToken;
  } while (token);
  return days;
}

const users = (n) => `${n} new user${n === 1 ? "" : "s"}`;

async function run() {
  const days = await signupDays();
  const today = dayOf(new Date());
  // Whole days up to and including yesterday, so a late run gives the same numbers.
  const yesterday = addDays(today, -1);
  const weekStart = addDays(today, -7);
  const fresh = days.filter((d) => d === yesterday).length;
  const week = days.filter((d) => d >= weekStart && d <= yesterday).length;
  if (!fresh && !ALWAYS) {
    console.log("Nothing to send.");
    return;
  }

  const res = await fetch(WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "studydough",
      content: `**${users(fresh)} yesterday**\n${week} in the last 7 days · ${days.length} in total`,
      allowed_mentions: { parse: [] },
    }),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}. Is DISCORD_WEBHOOK_URL still right?`);
  console.log("Sent.");
}

await run();
