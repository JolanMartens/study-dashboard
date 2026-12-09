#!/usr/bin/env node
/**
 * Copy one user's chapters into lessons (users/{uid}/chapters -> users/{uid}/lessons).
 *
 * Each chapter becomes one lesson in the same course, with the same title and order,
 * linked back to its chapter (chapter_ids). Status maps:
 *   todo -> todo, active -> todo, ready -> done, mastered -> reviewed
 * Every course that gets lessons is switched to Lessons tracking (track_lessons: true).
 * Chapters that already have a lesson linked to them are skipped, so running it twice is safe.
 *
 * Usage (needs firebase-admin and a service account key for the project):
 *   npm i --no-save firebase-admin
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *   node scripts/move-chapters-to-lessons.mjs --email someone@example.com            # dry run
 *   node scripts/move-chapters-to-lessons.mjs --uid <uid> --course <courseId>        # one course only
 *   node scripts/move-chapters-to-lessons.mjs --email someone@example.com --apply    # write
 *   ... --apply --delete-chapters   # also remove the chapters (lessons then aren't linked to them)
 *
 * Add --emulator to run against the local Firestore/Auth emulators instead of production.
 */
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const email = value("email");
let uid = value("uid");
const onlyCourse = value("course");
const apply = flag("apply");
const deleteChapters = flag("delete-chapters");

if (!email && !uid) {
  console.error("Give --email <address> or --uid <uid>.");
  process.exit(1);
}
if (flag("emulator")) {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
}

const STATUS = { todo: "todo", active: "todo", ready: "done", mastered: "reviewed" };

initializeApp(flag("emulator") ? { projectId: process.env.GCLOUD_PROJECT ?? "demo-study" } : { credential: applicationDefault() });
const db = getFirestore();

if (!uid) uid = (await getAuth().getUserByEmail(email)).uid;
const user = db.collection("users").doc(uid);

const [coursesSnap, chaptersSnap, lessonsSnap] = await Promise.all([
  user.collection("courses").get(),
  user.collection("chapters").get(),
  user.collection("lessons").get(),
]);
const courses = new Map(coursesSnap.docs.map((d) => [d.id, d.data()]));
const lessons = lessonsSnap.docs.map((d) => d.data());
const linked = new Set(lessons.flatMap((l) => l.chapter_ids ?? []));

const chapters = chaptersSnap.docs
  .map((d) => ({ id: d.id, ...d.data() }))
  .filter((c) => !onlyCourse || c.course_id === onlyCourse)
  .sort((a, b) => (a.course_id < b.course_id ? -1 : a.course_id > b.course_id ? 1 : (a.sort ?? 0) - (b.sort ?? 0)));

console.log(`User ${email ?? ""} (${uid}): ${chapters.length} chapters, ${lessons.length} lessons already.`);

const ops = [];
const touchedCourses = new Set();
const nextSort = {};
for (const c of chapters) {
  const course = courses.get(c.course_id);
  const name = course?.name ?? c.course_id;
  if (linked.has(c.id)) {
    console.log(`  skip  [${name}] ${c.title} (already has a lesson)`);
  } else {
    nextSort[c.course_id] ??= lessons
      .filter((l) => l.course_id === c.course_id)
      .reduce((m, l) => Math.max(m, l.sort ?? 0), 0);
    const lesson = {
      course_id: c.course_id,
      title: c.title,
      date: null,
      status: STATUS[c.status] ?? "todo",
      sort: ++nextSort[c.course_id],
      ...(!deleteChapters && { chapter_ids: [c.id] }),
      ...(STATUS[c.status] !== "todo" && STATUS[c.status] && c.status_at && { status_at: c.status_at }),
    };
    ops.push((b) => b.set(user.collection("lessons").doc(), lesson));
    touchedCourses.add(c.course_id);
    console.log(`  add   [${name}] ${c.title}  ${c.status} -> ${lesson.status}`);
  }
  if (deleteChapters) ops.push((b) => b.delete(user.collection("chapters").doc(c.id)));
}
for (const id of touchedCourses) {
  if (courses.has(id)) ops.push((b) => b.update(user.collection("courses").doc(id), { track_lessons: true }));
}
if (deleteChapters) {
  // Lessons that pointed at a deleted chapter would keep a dangling link.
  const gone = new Set(chapters.map((c) => c.id));
  for (const d of lessonsSnap.docs) {
    const dead = (d.data().chapter_ids ?? []).filter((x) => gone.has(x));
    if (dead.length) ops.push((b) => b.update(d.ref, { chapter_ids: FieldValue.arrayRemove(...dead) }));
  }
}

console.log(`\n${ops.length} writes${deleteChapters ? " (chapters will be deleted)" : " (chapters are kept)"}.`);
if (!apply) {
  console.log("Dry run. Nothing written. Add --apply to write.");
  process.exit(0);
}
for (let i = 0; i < ops.length; i += 450) {
  const batch = db.batch();
  ops.slice(i, i + 450).forEach((op) => op(batch));
  await batch.commit();
}
console.log("Done.");
