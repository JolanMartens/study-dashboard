/**
 * Sends studydough's phone notifications. A GitHub Action (.github/workflows/notifications.yml) runs this
 * every 5 minutes. For everyone who turned notifications on (Settings > Notifications) it sends:
 *
 *   - the morning overview: exams, planned study blocks and tasks due today or late, once a day, at the
 *     time they picked (or up to 3 hours later, if a run was late). Picking a later time after it was sent
 *     sends it again at that time;
 *   - due soon: one reminder per task or to-do, once per due date, from the chosen number of days before
 *     it's due, at the time they picked (never after 22:00).
 *
 * What was already sent is kept in push_state/{uid}, which the app itself can't read or write.
 *
 * Needs these environment variables (GitHub secrets):
 *   FIREBASE_SERVICE_ACCOUNT  the JSON key of a Firebase service account (Project settings › Service accounts)
 *   VAPID_PUBLIC_KEY          the public half of the key pair (same value as NEXT_PUBLIC_VAPID_PUBLIC_KEY on Vercel)
 *   VAPID_PRIVATE_KEY         its private half
 * Optional: DRY_RUN=1 (log instead of sending).
 */
import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import * as webpush from "web-push";

const SITE = "https://studydough.vercel.app";
const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const DRY = process.env.DRY_RUN === "1";
/** A late run still sends the morning overview up to this long after the chosen time. */
const MORNING_WINDOW_MIN = 180;
/** No due-soon reminders after this time (they wait for the next day). */
const QUIET_FROM = "22:00";

if (!process.env.FIREBASE_SERVICE_ACCOUNT || !process.env.VAPID_PRIVATE_KEY || !PUBLIC_KEY) {
  console.log(
    "FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY isn't set: nothing to do. See README › Phone notifications.",
  );
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
webpush.setVapidDetails(SITE, PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

// ---------- Texts (English and Dutch, like the app) ----------

const TEXT = {
  en: {
    morningTitle: "Good morning! Here's your day",
    testTitle: "studydough",
    testBody: "Notifications from the server work. Your morning overview and reminders will come like this.",
    nothing: "Nothing planned for today. Enjoy it!",
    exam: (name, time) => `Exam today: ${name}${time ? ` at ${time}` : ""}`,
    late: (title) => `Late: ${title}`,
    due: (title) => `Due today: ${title}`,
    review: (name) => `Review: ${name}`,
    more: (n) => `+${n} more`,
    dueTitle: (n, when) => (n === 1 ? `Due ${when}` : `${n} tasks due soon`),
    dueLine: (title, when) => `${title} · ${when}`,
    today: "today",
    tomorrow: "tomorrow",
    inDays: (n) => `in ${n} days`,
  },
  nl: {
    morningTitle: "Goedemorgen! Dit is je dag",
    testTitle: "studydough",
    testBody: "Meldingen van de server werken. Je ochtendoverzicht en herinneringen komen zo binnen.",
    nothing: "Niets gepland vandaag. Geniet ervan!",
    exam: (name, time) => `Examen vandaag: ${name}${time ? ` om ${time}` : ""}`,
    late: (title) => `Te laat: ${title}`,
    due: (title) => `Vandaag af: ${title}`,
    review: (name) => `Herhalen: ${name}`,
    more: (n) => `+${n} meer`,
    dueTitle: (n, when) => (n === 1 ? `Af ${when}` : `${n} taken binnenkort af`),
    dueLine: (title, when) => `${title} · ${when}`,
    today: "vandaag",
    tomorrow: "morgen",
    inDays: (n) => `over ${n} dagen`,
  },
};

// ---------- Time in the user's time zone ----------

/** Date ("YYYY-MM-DD") and time ("HH:MM") right now in a time zone. */
function localNow(tz) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
  } catch {
    return localNow("Europe/Brussels");
  }
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

const minutes = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

// ---------- Reading someone's data ----------

const live = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => !r._del);

/** Names of courses, chapters and lessons by id (only the ones we need). */
async function names(uid, table, ids) {
  const out = new Map();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return out;
  const refs = unique.map((id) => db.doc(`users/${uid}/${table}/${id}`));
  for (let i = 0; i < refs.length; i += 100) {
    const snaps = await db.getAll(...refs.slice(i, i + 100));
    for (const s of snaps) if (s.exists && !s.get("_del")) out.set(s.id, s.get("name") || s.get("title") || "");
  }
  return out;
}

function shortList(lines, L, max = 5) {
  if (lines.length <= max) return lines.join("\n");
  return [...lines.slice(0, max - 1), L.more(lines.length - (max - 1))].join("\n");
}

async function morningOverview(uid, today, L) {
  const [blocksSnap, examsSnap, tasksSnap] = await Promise.all([
    db.collection(`users/${uid}/blocks`).where("date", "==", today).get(),
    db.collection(`users/${uid}/exams`).where("date", "==", today).get(),
    db.collection(`users/${uid}/tasks`).where("due_date", "<=", today).get(),
  ]);
  const blocks = live(blocksSnap)
    .filter((b) => !b.done)
    .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0) || (a.sort ?? 0) - (b.sort ?? 0));
  const exams = live(examsSnap).sort((a, b) => String(a.time ?? "").localeCompare(String(b.time ?? "")));
  const tasks = live(tasksSnap)
    .filter((t) => t.status !== "done" && t.due_date)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const [courses, chapters, lessons] = await Promise.all([
    names(uid, "courses", [...blocks.map((b) => b.course_id), ...exams.map((e) => e.course_id)]),
    names(
      uid,
      "chapters",
      blocks.map((b) => b.chapter_id),
    ),
    names(
      uid,
      "lessons",
      blocks.map((b) => b.lesson_id),
    ),
  ]);
  // A task planned as a block today shows as that block, not twice.
  const planned = new Set(blocks.map((b) => b.task_id).filter(Boolean));

  const lines = [];
  for (const e of exams) lines.push(L.exam(e.title || courses.get(e.course_id) || "?", e.time));
  for (const b of blocks) {
    const what = b.text || chapters.get(b.chapter_id) || lessons.get(b.lesson_id) || courses.get(b.course_id) || "";
    if (!what) continue;
    const course = b.chapter_id || b.lesson_id ? courses.get(b.course_id) : null;
    const label = course && course !== what ? `${what} (${course})` : what;
    lines.push(b.kind === "review" ? L.review(label) : label);
  }
  for (const t of tasks) {
    if (planned.has(t.id)) continue;
    lines.push(t.due_date < today ? L.late(t.title) : L.due(t.title));
  }
  return { title: L.morningTitle, body: lines.length ? shortList(lines, L) : L.nothing, url: "/day", tag: "morning" };
}

async function dueSoon(uid, today, daysAhead, sentDue, L) {
  const snap = await db
    .collection(`users/${uid}/tasks`)
    .where("due_date", ">=", today)
    .where("due_date", "<=", addDays(today, daysAhead))
    .get();
  const tasks = live(snap)
    .filter((t) => t.status !== "done" && sentDue[t.id] !== t.due_date)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  if (!tasks.length) return null;
  const when = (iso) => {
    const n = daysBetween(today, iso);
    return n === 0 ? L.today : n === 1 ? L.tomorrow : L.inDays(n);
  };
  const msg =
    tasks.length === 1
      ? { title: L.dueTitle(1, when(tasks[0].due_date)), body: tasks[0].title }
      : {
          title: L.dueTitle(tasks.length),
          body: shortList(
            tasks.map((t) => L.dueLine(t.title, when(t.due_date))),
            L,
          ),
        };
  return { ...msg, url: "/", tasks };
}

// ---------- Sending ----------

/** Send to every device. Gives back the endpoints that are gone for good (to remove from the profile). */
async function push(subs, payload) {
  const gone = [];
  let delivered = 0;
  for (const s of subs) {
    if (DRY) {
      console.log(`  would send to ${s.device}:`, JSON.stringify(payload));
      delivered++;
      continue;
    }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), {
        TTL: 4 * 3600,
        // "normal" lets Android hold a push back until the phone wakes up, so a 07:00 overview would come late.
        urgency: "high",
      });
      delivered++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.endpoint);
      else console.warn(`  push to ${s.device} failed: ${e.statusCode ?? ""} ${e.body ?? e.message}`);
    }
  }
  return { gone, delivered };
}

async function run() {
  const users = await db.collection("users").where("push_on", "==", true).get();
  console.log(`${users.size} profile(s) with notifications on`);
  let sent = 0;
  for (const userDoc of users.docs) {
    const uid = userDoc.id;
    const p = userDoc.data();
    const subs = Array.isArray(p.push_subs) ? p.push_subs.filter((s) => s?.endpoint && s?.keys) : [];
    if (!subs.length) continue;
    const L = TEXT[p.language === "nl" ? "nl" : "en"];
    const { date: today, time: now } = localNow(p.tz || "Europe/Brussels");
    const stateRef = db.doc(`push_state/${uid}`);
    const state = (await stateRef.get()).data() ?? {};
    const patch = {};
    const goneAll = new Set();

    try {
      // A test you asked for in Settings > Notifications ("Test from the server").
      if (p.push_test === true) {
        const { gone, delivered } = await push(subs, {
          title: L.testTitle,
          body: L.testBody,
          url: "/settings#notifications",
        });
        gone.forEach((g) => goneAll.add(g));
        console.log(`  test push: ${delivered} of ${subs.length} device(s)`);
        if (!DRY) await userDoc.ref.update({ push_test: FieldValue.delete() });
        if (delivered) sent++;
      }

      // Morning overview: once a day, but if you pick a later time after it was sent, it comes again then.
      const at = minutes(p.notify_morning_at || "07:30");
      if (
        p.notify_morning !== false &&
        (state.morning !== today || at > minutes(state.morning_at ?? "00:00")) &&
        minutes(now) >= at &&
        minutes(now) < at + MORNING_WINDOW_MIN
      ) {
        const msg = await morningOverview(uid, today, L);
        const { gone, delivered } = await push(subs, msg);
        gone.forEach((g) => goneAll.add(g));
        if (delivered) {
          patch.morning = today;
          patch.morning_at = now;
          sent++;
        }
      }

      // Due soon
      const dueAt = minutes(p.notify_due_at || "18:00");
      const quiet = Math.max(minutes(QUIET_FROM), dueAt + 60);
      if (p.notify_due !== false && minutes(now) >= dueAt && minutes(now) < quiet) {
        const sentDue = state.due ?? {};
        const days = Number.isFinite(p.notify_due_days) ? p.notify_due_days : 1;
        const msg = await dueSoon(uid, today, days, sentDue, L);
        if (msg) {
          const { tasks, ...payload } = msg;
          const alive = subs.filter((s) => !goneAll.has(s.endpoint));
          const { gone, delivered } = await push(alive, payload);
          gone.forEach((g) => goneAll.add(g));
          if (delivered) {
            // Remember per task which due date we reminded about; forget tasks that are long past.
            const kept = Object.fromEntries(Object.entries(sentDue).filter(([, d]) => d >= addDays(today, -7)));
            for (const t of tasks) kept[t.id] = t.due_date;
            patch.due = kept;
            sent++;
          }
        }
      }
    } catch (e) {
      console.warn(`  ${uid}: ${e.message}`);
    }

    if (Object.keys(patch).length && !DRY) await stateRef.set(patch, { merge: true });
    if (goneAll.size && !DRY) {
      const left = subs.filter((s) => !goneAll.has(s.endpoint));
      await userDoc.ref.update({
        push_subs: left,
        push_on: left.length > 0,
      });
    }
  }
  console.log(`sent ${sent} notification(s)`);
  console.log(
    "Morning overviews go out from each person's chosen time (up to 3 hours later), due-soon reminders from their chosen time until 22:00, each once.",
  );
}

await run();
