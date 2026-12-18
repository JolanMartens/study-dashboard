#!/usr/bin/env node
/*
 * studydough admin, run on YOUR computer only. The website has no admin page on purpose: there's nothing
 * for an attacker to find. This script talks to Firebase with a private key that never leaves your computer.
 *
 * One-time setup:
 *   1. Firebase console > Project settings > Service accounts > Generate new private key.
 *   2. Save the file OUTSIDE this repository, for example ~/keys/studydough-admin.json. Never commit it.
 *   3. Run commands with the path in an environment variable:
 *        GOOGLE_APPLICATION_CREDENTIALS=~/keys/studydough-admin.json node scripts/admin.mjs stats
 *
 * Commands:
 *   stats                     sign-ups per week, active users (1/7/30 days), and who came back after 7 and 30 days
 *   find <email>              show the user id and dates for an email address
 *   ban <email or uid>        block all writes (security rules) and disable the login
 *   unban <email or uid>      undo a ban
 *   bans                      list banned accounts
 *   snapshot                  save today's numbers to Firestore as stats/<date> (the daily GitHub Action runs this)
 *   cleanup-images            delete pictures in R2 that nothing points to anymore (weekly GitHub Action)
 *
 * Banning also works without this script: in the Firebase console, create a document banned/<user id> in
 * Firestore and disable the user under Authentication > Users.
 */
import { initializeApp, applicationDefault, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const emulator = process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST;
// GitHub Actions passes the key's contents (a secret) instead of a file path.
const keyJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !emulator && !keyJson) {
  console.error("Set GOOGLE_APPLICATION_CREDENTIALS to the path of your service account key (see the top of this file).");
  process.exit(1);
}
initializeApp(
  emulator
    ? { projectId: process.env.GCLOUD_PROJECT || "demo-rules" }
    : { credential: keyJson ? cert(JSON.parse(keyJson)) : applicationDefault() },
);
const auth = getAuth();
const db = getFirestore();
const DAY = 24 * 3600 * 1000;

async function allUsers() {
  const users = [];
  let token;
  do {
    const page = await auth.listUsers(1000, token);
    users.push(...page.users);
    token = page.pageToken;
  } while (token);
  return users;
}

/** Last time the account was used: Firebase refreshes the login token about every hour while the app is open. */
const lastSeen = (u) =>
  Math.max(
    Date.parse(u.metadata.lastRefreshTime ?? "") || 0,
    Date.parse(u.metadata.lastSignInTime ?? "") || 0,
    Date.parse(u.metadata.creationTime),
  );

async function resolve(who) {
  if (!who) throw new Error("Give an email address or a user id.");
  return who.includes("@") ? auth.getUserByEmail(who) : auth.getUser(who);
}

/** The numbers, as one object (used by stats and snapshot). */
async function numbers() {
  const users = await allUsers();
  const now = Date.now();
  const active = (days) => users.filter((u) => now - lastSeen(u) < days * DAY).length;
  const retention = (d) => {
    const cohort = users.filter((u) => now - Date.parse(u.metadata.creationTime) >= d * DAY);
    const back = cohort.filter((u) => lastSeen(u) - Date.parse(u.metadata.creationTime) >= d * DAY);
    return { cohort: cohort.length, stayed: back.length, pct: cohort.length ? Math.round((100 * back.length) / cohort.length) : 0 };
  };
  const signedUpSince = (days) => users.filter((u) => now - Date.parse(u.metadata.creationTime) < days * DAY).length;
  return {
    accounts: users.length,
    disabled: users.filter((u) => u.disabled).length,
    active_1d: active(1),
    active_7d: active(7),
    active_30d: active(30),
    signups_1d: signedUpSince(1),
    signups_7d: signedUpSince(7),
    signups_30d: signedUpSince(30),
    retention_7d: retention(7),
    retention_30d: retention(30),
  };
}

async function snapshot() {
  const n = await numbers();
  const date = new Date().toISOString().slice(0, 10);
  // stats/ has no security rule, so the app can't read or write it; you see it in the Firebase console.
  await db.doc(`stats/${date}`).set({ ...n, at: FieldValue.serverTimestamp() });
  console.log(`Saved stats/${date}:`, n);
}

async function stats() {
  const users = await allUsers();
  const now = Date.now();
  const active = (days) => users.filter((u) => now - lastSeen(u) < days * DAY).length;
  console.log(`\nAccounts: ${users.length}  (disabled: ${users.filter((u) => u.disabled).length})`);
  console.log(`Active in the last day: ${active(1)}   7 days: ${active(7)}   30 days: ${active(30)}`);

  // Retention: of the people who signed up long enough ago, how many were still using it later on.
  for (const d of [7, 30]) {
    const cohort = users.filter((u) => now - Date.parse(u.metadata.creationTime) >= d * DAY);
    const back = cohort.filter((u) => lastSeen(u) - Date.parse(u.metadata.creationTime) >= d * DAY);
    const pct = cohort.length ? Math.round((100 * back.length) / cohort.length) : 0;
    console.log(`Still using it ${d}+ days after signing up: ${back.length} of ${cohort.length} (${pct}%)`);
  }

  // Sign-ups per week, last 12 weeks.
  console.log("\nSign-ups per week (newest first):");
  for (let w = 0; w < 12; w++) {
    const to = now - w * 7 * DAY;
    const from = to - 7 * DAY;
    const n = users.filter((u) => {
      const c = Date.parse(u.metadata.creationTime);
      return c >= from && c < to;
    }).length;
    const label = new Date(from).toISOString().slice(0, 10);
    console.log(`  week of ${label}  ${"█".repeat(n)} ${n}`);
  }
  console.log("\nNote: 'active' is based on Firebase's login refresh time, so it's close but not exact.\n");
}

async function find(who) {
  const u = await resolve(who);
  const banned = (await db.doc(`banned/${u.uid}`).get()).exists;
  console.log({
    uid: u.uid,
    email: u.email,
    name: u.displayName,
    created: u.metadata.creationTime,
    lastSeen: new Date(lastSeen(u)).toISOString(),
    disabled: u.disabled,
    banned,
  });
}

async function ban(who) {
  const u = await resolve(who);
  await db.doc(`banned/${u.uid}`).set({ email: u.email ?? null, at: FieldValue.serverTimestamp() });
  await auth.updateUser(u.uid, { disabled: true });
  // Ends their current sessions within the hour (their login tokens can't be refreshed anymore).
  await auth.revokeRefreshTokens(u.uid);
  // Take down what others can see from them.
  await db.doc(`public_profiles/${u.uid}`).delete().catch(() => {});
  console.log(`Banned ${u.email ?? u.uid}. Writes are refused right away; sign-in is disabled.`);
}

async function unban(who) {
  const u = await resolve(who);
  await db.doc(`banned/${u.uid}`).delete();
  await auth.updateUser(u.uid, { disabled: false });
  console.log(`Unbanned ${u.email ?? u.uid}.`);
}

async function bans() {
  const snap = await db.collection("banned").get();
  if (snap.empty) return console.log("No banned accounts.");
  for (const d of snap.docs) console.log(d.id, d.data().email ?? "", d.data().at?.toDate?.().toISOString() ?? "");
}

const [cmd, arg] = process.argv.slice(2);
/** Pictures in R2 that no profile, image widget or slideshow photo points to anymore, older than a day. */
async function cleanupImages() {
  const { AwsClient } = await import("aws4fetch");
  const endpoint = (process.env.R2_ENDPOINT ?? "").replace(/\/$/, "");
  const bucket = process.env.R2_BUCKET;
  const base = (process.env.NEXT_PUBLIC_IMAGE_BASE_URL ?? "").replace(/\/$/, "");
  if (!endpoint || !bucket || !base || !process.env.R2_ACCESS_KEY_ID)
    throw new Error("Set R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and NEXT_PUBLIC_IMAGE_BASE_URL.");
  const r2 = new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  // Everything in the bucket, with its age.
  const objects = [];
  let token = "";
  do {
    const q = new URLSearchParams({ "list-type": "2", prefix: "u/", "max-keys": "1000" });
    if (token) q.set("continuation-token", token);
    const xml = await (await r2.fetch(`${endpoint}/${bucket}?${q}`)).text();
    for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<LastModified>([^<]+)<\/LastModified>/g))
      objects.push({ key: m[1].replace(/&amp;/g, "&"), at: Date.parse(m[2]) });
    token = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? "";
  } while (token);

  // Every picture address still in use. Only the users who have pictures are read.
  const used = new Set();
  const uids = [...new Set(objects.map((o) => o.key.split("/")[1]))];
  for (const uid of uids) {
    const profile = (await db.doc(`users/${uid}`).get()).data();
    if (profile?.photo) used.add(profile.photo);
    for (const d of (await db.collection(`users/${uid}/widgets`).get()).docs) {
      const url = d.data().config?.dataUrl;
      if (url) used.add(url);
    }
    for (const d of (await db.collection(`users/${uid}/images`).get()).docs) if (d.data().dataUrl) used.add(d.data().dataUrl);
  }
  let removed = 0;
  for (const o of objects) {
    if (used.has(`${base}/${o.key}`) || Date.now() - o.at < DAY) continue;
    const res = await r2.fetch(`${endpoint}/${bucket}/${o.key}`, { method: "DELETE" });
    if (res.ok) removed++;
  }
  console.log(`Pictures: ${objects.length}, in use: ${used.size}, removed: ${removed}.`);
}

const commands = { stats, find, ban, unban, bans, snapshot, "cleanup-images": cleanupImages };
if (!commands[cmd]) {
  console.log(
    "Usage: node scripts/admin.mjs <stats | find <email> | ban <email|uid> | unban <email|uid> | bans | snapshot | cleanup-images>",
  );
  process.exit(cmd ? 1 : 0);
}
commands[cmd](arg).catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
