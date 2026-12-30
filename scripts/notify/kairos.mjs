/**
 * Tells people they can install Kairos. The Notifications Action (.github/workflows/notifications.yml) runs this
 * every 5 minutes. On /kairos the owner sends the install link to people who signed up for the closed test; that
 * sets push: "due" on kairos_testers/{uid}. This sends the notification to that person's devices, once. It opens
 * studydough, which shows the link and how to install.
 *
 * This repository is public and so are its Action logs: never log email addresses, user ids or numbers here.
 *
 * Needs FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, like send.mjs.
 */
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import * as webpush from "web-push";

const { FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
if (!FIREBASE_SERVICE_ACCOUNT || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.log("FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY isn't set: nothing to do.");
  process.exit(0);
}

const TEXT = {
  en: { title: "You can install Kairos now", body: "You're a tester. Tap for the link and how to install it." },
  nl: { title: "Je kunt Kairos nu installeren", body: "Je bent tester. Tik voor de link en hoe je hem installeert." },
};

initializeApp({ credential: cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
webpush.setVapidDetails("https://studydough.vercel.app", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const due = await db.collection("kairos_testers").where("push", "==", "due").get();
for (const tester of due.docs) {
  try {
    const user = await db.doc(`users/${tester.id}`).get();
    const subs = (user.get("push_subs") ?? []).filter((s) => s?.endpoint && s?.keys);
    const payload = JSON.stringify({ ...TEXT[user.get("language") === "nl" ? "nl" : "en"], url: "/", tag: "kairos" });
    const gone = new Set();
    let delivered = 0;
    let retry = false;
    for (const s of subs) {
      try {
        // Kept for a week: it isn't about today, and a computer can be off for a while.
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, {
          TTL: 7 * 24 * 3600,
          urgency: "high",
        });
        delivered++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) gone.add(s.endpoint);
        else retry = true;
      }
    }
    if (gone.size) {
      const left = subs.filter((s) => !gone.has(s.endpoint));
      await user.ref.update({ push_subs: left, ...(left.length ? {} : { push_on: false }) });
    }
    // Nothing arrived, but it might next time: leave it for the next run.
    if (!delivered && retry) continue;
    await tester.ref.update({ push: delivered ? "sent" : "none" });
  } catch {
    // They may have just taken themselves off the list.
    console.warn("One notification failed.");
  }
}
console.log("Done.");
