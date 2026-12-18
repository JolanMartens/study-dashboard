// Security rules tests. Run with: npm run test:rules (starts the Firestore emulator, needs Java).
import { after, before, beforeEach, describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";

let env;
const alice = () => env.authenticatedContext("alice").firestore();
const bob = () => env.authenticatedContext("bob").firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const ban = (uid) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "banned", uid), { at: 1 }));

describe("own data", () => {
  it("owner can write and read a task", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/tasks/t1"), { title: "x" }));
    await assertSucceeds(getDoc(doc(alice(), "users/alice/tasks/t1")));
  });
  it("a big save batch (like the save queue sends) still works with the ban check", async () => {
    const db = alice();
    const b = writeBatch(db);
    for (let i = 0; i < 450; i++) b.set(doc(db, `users/alice/sessions/s${i}`), { minutes: 25, _u: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  it("others can't read or write it", async () => {
    await assertFails(getDoc(doc(bob(), "users/alice/tasks/t1")));
    await assertFails(setDoc(doc(bob(), "users/alice/tasks/t1"), { title: "x" }));
  });
  it("unknown tables are refused", async () => {
    await assertFails(setDoc(doc(alice(), "users/alice/junk/t1"), { a: 1 }));
  });
  it("rows with too many fields are refused", async () => {
    const big = Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`f${i}`, i]));
    await assertFails(setDoc(doc(alice(), "users/alice/tasks/t1"), big));
  });
  it("very long ids are refused", async () => {
    await assertFails(setDoc(doc(alice(), `users/alice/tasks/${"x".repeat(65)}`), { a: 1 }));
  });
});

describe("ban switch", () => {
  it("a banned user can't write but can still read and delete", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/tasks/t1"), { title: "x" }));
    await ban("alice");
    await assertFails(setDoc(doc(alice(), "users/alice/tasks/t2"), { title: "y" }));
    await assertFails(setDoc(doc(alice(), "users/alice"), { theme: "dark" }));
    await assertSucceeds(getDoc(doc(alice(), "users/alice/tasks/t1")));
    await assertSucceeds(deleteDoc(doc(alice(), "users/alice/tasks/t1")));
  });
  it("nobody can read or write the ban list", async () => {
    await assertFails(getDoc(doc(alice(), "banned/alice")));
    await assertFails(deleteDoc(doc(alice(), "banned/alice")));
  });
});

describe("rate limits", () => {
  const share = (db, code) => {
    const b = writeBatch(db);
    b.set(doc(db, "shared", code), { owner: "alice", name: "Bio", chapters: ["a"] });
    b.set(doc(db, "limits/alice"), { share: serverTimestamp() }, { merge: true });
    return b.commit();
  };
  it("a share without a stamp is refused", async () => {
    await assertFails(setDoc(doc(alice(), "shared/AAAAAA"), { owner: "alice", name: "Bio", chapters: [] }));
  });
  it("the first share works, a second right after is refused", async () => {
    await assertSucceeds(share(alice(), "AAAAAA"));
    await assertFails(share(alice(), "BBBBBB"));
  });
  it("the stamp can't be reset by deleting it", async () => {
    await assertSucceeds(share(alice(), "AAAAAA"));
    await assertFails(deleteDoc(doc(alice(), "limits/alice")));
  });
  it("friend notes need a stamp too", async () => {
    const db = alice();
    await assertFails(setDoc(doc(db, "friend_requests/bob_alice"), { from: "alice", to: "bob", at: serverTimestamp() }));
    const b = writeBatch(db);
    b.set(doc(db, "friend_requests/bob_alice"), { from: "alice", to: "bob", at: serverTimestamp() });
    b.set(doc(db, "limits/alice"), { friend: serverTimestamp() }, { merge: true });
    await assertSucceeds(b.commit());
  });
});

describe("public profiles", () => {
  const pub = (extra = {}) => ({
    uid: "alice", name: "Alice", photoURL: null, studying: null, weekMinutes: 0, todayMinutes: 0, streak: 0,
    courses: [], updated_at: "2026-12-18", ...extra,
  });
  it("a normal profile is fine", async () => {
    await assertSucceeds(setDoc(doc(alice(), "public_profiles/alice"), pub()));
  });
  it("unknown fields are refused", async () => {
    await assertFails(setDoc(doc(alice(), "public_profiles/alice"), pub({ junk: "x" })));
  });
  it("huge names are refused", async () => {
    await assertFails(setDoc(doc(alice(), "public_profiles/alice"), pub({ name: "x".repeat(101) })));
  });
});
