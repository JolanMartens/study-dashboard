import { getApp, getApps, initializeApp } from "firebase/app";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  getDocsFromServer,
  getCountFromServer,
  increment,
  initializeFirestore,
  query,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentSnapshot,
  type QuerySnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
  deleteDoc,
  deleteField,
  onSnapshot,
  runTransaction,
  updateDoc,
  waitForPendingWrites,
  type Firestore,
} from "firebase/firestore";
import type { Profile } from "../types";
import type { KairosTest, KairosTester } from "../kairos";
import type { RoomMe } from "../roomMe";
import { firebaseConfig, useEmulator } from "./env";
import {
  TABLES,
  type Backend,
  type PublicProfile,
  type Row,
  type SharedCourse,
  type StudyRoom,
  type TableName,
} from "./types";
import { clearSnapshot, laterMark, readSnapshot, writeSnapshot, type SyncMark, type SyncSnapshot } from "./syncCache";
import { countReads, countWrites, onUsageSend, sendUsage, type UsageDay } from "../usage";
import { t } from "@/lib/i18n";

/**
 * Every few days this browser's copy is checked against the database: per table we only ask for the number of rows
 * (about 1 read per 1,000 rows), and download a table again only when the numbers differ.
 */
const CHECK_EVERY_MS = 3 * 24 * 3600 * 1000;
/** Still download everything once a month, which also clears out old tombstones. */
const FULL_LOAD_EVERY_MS = 30 * 24 * 3600 * 1000;
/** Deleted rows stay behind as tombstones this long, so every device sees the delete. */
const TOMBSTONE_TTL_MS = 30 * 24 * 3600 * 1000;

const kairosTest = (snap: DocumentSnapshot): KairosTest => {
  const v = snap.data({ serverTimestamps: "estimate" });
  return {
    email: v?.email ?? "",
    at: v?.at instanceof Timestamp ? v.at.toMillis() : 0,
    status: v?.status === "invited" ? "invited" : "waiting",
    link: v?.link ?? null,
  };
};

/** What a query costs: a read per row, and one read when it finds nothing. Nothing when this browser answered it. */
const readsOf = (snap: QuerySnapshot) => (snap.metadata.fromCache ? 0 : Math.max(1, snap.size));

/** Counts the reads of a live document: one to start, then one per change from the server. */
function liveReads(source: "friends" | "room" | "room-me") {
  countReads(source);
  let first = true;
  return (snap: DocumentSnapshot) => {
    if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
    if (!first) countReads(source);
    first = false;
  };
}

/** Short, easy-to-type share codes (no 0/O or 1/I). */
export function makeCode(len = 6) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

/*
 * Friends' public profiles, live. One listener per friend is shared by everything that shows them (the
 * Friends tab and the Friends widget), and it stays open for a minute after you leave a page, so moving
 * between pages doesn't download every friend again. While the tab is hidden for a few minutes the
 * listeners pause (a busy friend would otherwise cost a read on every change while nobody looks), and they
 * pick up again when you come back.
 */
type FriendFeed = {
  value: PublicProfile | null | undefined;
  subs: Set<(p: PublicProfile | null) => void>;
  off: (() => void) | null;
  linger: ReturnType<typeof setTimeout> | null;
};
const friendFeeds = new Map<string, FriendFeed>();
const FRIEND_LINGER_MS = 60_000;
const FRIEND_PAUSE_HIDDEN_MS = 3 * 60_000;
let friendPause: ReturnType<typeof setTimeout> | null = null;
let friendVisibilityHooked = false;
let friendDb: Firestore | null = null;

function friendListen(uid: string, feed: FriendFeed) {
  if (feed.off || !friendDb) return;
  const counted = liveReads("friends");
  feed.off = onSnapshot(
    doc(friendDb, "public_profiles", uid),
    (snap) => {
      counted(snap);
      feed.value = snap.exists() ? (snap.data() as PublicProfile) : null;
      feed.subs.forEach((s) => s(feed.value!));
    },
    () => {
      feed.value = null;
      feed.subs.forEach((s) => s(null));
    },
  );
}

function hookFriendVisibility() {
  if (friendVisibilityHooked || typeof document === "undefined") return;
  friendVisibilityHooked = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      friendPause ??= setTimeout(() => {
        friendPause = null;
        friendFeeds.forEach((f) => {
          f.off?.();
          f.off = null;
        });
      }, FRIEND_PAUSE_HIDDEN_MS);
    } else {
      if (friendPause) clearTimeout(friendPause);
      friendPause = null;
      friendFeeds.forEach((f, uid) => f.subs.size && friendListen(uid, f));
    }
  });
}

function friendWatch(uid: string, cb: (p: PublicProfile | null) => void) {
  hookFriendVisibility();
  let feed = friendFeeds.get(uid);
  if (!feed) {
    feed = { value: undefined, subs: new Set(), off: null, linger: null };
    friendFeeds.set(uid, feed);
  }
  const f = feed;
  if (f.linger) clearTimeout(f.linger);
  f.linger = null;
  f.subs.add(cb);
  // Already known: show it right away (the listener only calls back on the next change).
  if (f.value !== undefined) {
    const v = f.value;
    queueMicrotask(() => f.subs.has(cb) && cb(v));
  }
  if (!(typeof document !== "undefined" && document.visibilityState === "hidden" && !f.off)) friendListen(uid, f);
  return () => {
    f.subs.delete(cb);
    if (f.subs.size) return;
    f.linger = setTimeout(() => {
      f.off?.();
      friendFeeds.delete(uid);
    }, FRIEND_LINGER_MS);
  };
}

/*
 * Data layout in Firestore (each user only ever touches their own branch):
 *   users/{uid}                 -> profile (theme, active term, columns)
 *   users/{uid}/{table}/{id}    -> tasks, courses, chapters, years, terms, contexts, widgets, sessions, images
 *   shared/{code}               -> a course someone shared (readable by any signed-in user with the code)
 *   public_profiles/{uid}       -> what you show friends on the Friends tab (only if you turn sharing on)
 *   usage/{day}                 -> how many reads and writes each feature made that day, for everyone together
 *   rooms/{code}                -> a study room with a shared focus timer (anyone signed in with the code)
 * See firestore.rules for the security rules.
 */
/** The server time stored in a row's _u, if any. */
function markOf(u: unknown): SyncMark | null {
  return u instanceof Timestamp ? { s: u.seconds, n: u.nanoseconds } : null;
}

export function createFirebaseBackend(): Backend {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db: Firestore = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
  friendDb = db;
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  onUsageSend(async ({ day, r, w }) => {
    if (!auth.currentUser) throw new Error("Not signed in");
    const plus = (counts: Record<string, number>) =>
      Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, increment(n)]));
    // Sending this is a write too.
    const writes = { ...w, usage: (w.usage ?? 0) + 1 };
    // Without reads, leave `r` out: merging an empty map would wipe the reads already there.
    const reads = Object.keys(r).length ? { r: plus(r) } : {};
    await setDoc(doc(db, "usage", day), { ...reads, w: plus(writes) }, { merge: true });
  });

  const userDoc = (uid: string) => doc(db, "users", uid);
  const rowDoc = (uid: string, table: TableName, id: string) => doc(db, "users", uid, table, id);

  /**
   * Compares this browser's copy with the database by counting rows (all rows minus tombstones), and downloads the
   * tables that differ again.
   */
  const verifyCounts = async (uid: string, tables: Record<TableName, Row[]>) => {
    const counts = await Promise.all(
      TABLES.map(async (tbl) => {
        const col = collection(db, "users", uid, tbl);
        const [all, dead] = await Promise.all([
          getCountFromServer(col),
          getCountFromServer(query(col, where("_del", "==", true))),
        ]);
        // One read per 1,000 rows counted, and at least one per question.
        countReads("open-check", Math.max(1, Math.ceil(all.data().count / 1000)) + 1);
        return all.data().count - dead.data().count;
      }),
    );
    const wrong = TABLES.filter((tbl, i) => counts[i] !== tables[tbl].length);
    if (wrong.length) console.info("Downloading tables that differ again:", wrong.join(", "));
    return Promise.all(
      wrong.map(async (tbl) => {
        const snap = await getDocsFromServer(collection(db, "users", uid, tbl));
        countReads("open-check", readsOf(snap));
        let mark: SyncMark | null = null;
        const rows: Row[] = [];
        for (const d of snap.docs) {
          const { _u, _del, ...data } = d.data();
          mark = laterMark(mark, markOf(_u));
          if (!_del) rows.push({ ...data, id: d.id } as Row);
        }
        return { tbl, rows, mark };
      }),
    );
  };

  return {
    onAuth(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(
          u
            ? {
                uid: u.uid,
                email: u.email,
                name: u.displayName,
                photoURL: u.photoURL,
              }
            : null,
        ),
      );
    },
    async signInWithGoogle() {
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async signInWithEmail(email, password) {
      await signInWithEmailAndPassword(auth, email, password);
    },
    async signUpWithEmail(name, email, password) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email);
    },
    async signOut() {
      // Don't leave a copy of your data in this browser after signing out.
      if (auth.currentUser) await clearSnapshot(auth.currentUser.uid);
      await signOut(auth);
    },

    async loadAll(uid) {
      const now = Date.now();
      // The profile, this browser's copy and the rows changed since that copy are asked for side by side,
      // so opening the app waits for the network once instead of twice. What's used is the same as
      // before: the quick sync only counts when the profile exists, otherwise it's the full download.
      const cachedP = readSnapshot(uid);
      const profileP = getDoc(userDoc(uid));
      const quickP = cachedP.then(async (cached) => {
        if (!cached || now - cached.fullAt >= FULL_LOAD_EVERY_MS || now < cached.fullAt) return null;
        // Changes saved just before the last reload may still be on their way: let them land first.
        await Promise.race([waitForPendingWrites(db), new Promise((r) => setTimeout(r, 5000))]);
        const snaps = await Promise.all(
          TABLES.map((t) => {
            const m = cached.marks[t];
            return getDocsFromServer(
              query(
                collection(db, "users", uid, t),
                // Strictly later: rows saved together share one time and are always seen together, so asking for
                // that same time again would only download your last bundle on every visit.
                where("_u", ">", m ? new Timestamp(m.s, m.n) : new Timestamp(0, 0)),
              ),
            );
          }),
        );
        countReads(
          "open-changes",
          snaps.reduce((n, s) => n + readsOf(s), 0),
        );
        return { cached, snaps };
      });
      // Handled below; this only keeps an early failure from being reported as unhandled.
      quickP.catch(() => {});

      const profileSnap = await profileP;
      if (!profileSnap.metadata.fromCache) countReads("open-profile");
      const profile = profileSnap.exists() ? (profileSnap.data() as Profile) : null;

      // Quick sync: start from this browser's copy and only download rows changed since then.
      if (profile) {
        try {
          const quick = await quickP;
          if (quick) {
            const { cached, snaps } = quick;
            const tables = {} as Record<TableName, Row[]>;
            const marks = { ...cached.marks };
            TABLES.forEach((t, i) => {
              const byId = new Map((cached.tables[t] ?? []).map((r) => [r.id, r]));
              for (const d of snaps[i].docs) {
                const { _u, _del, ...data } = d.data();
                marks[t] = laterMark(marks[t], markOf(_u));
                if (_del) byId.delete(d.id);
                else byId.set(d.id, { ...data, id: d.id } as Row);
              }
              tables[t] = [...byId.values()];
            });
            let checkedAt = cached.checkedAt ?? cached.fullAt;
            if (now - checkedAt >= CHECK_EVERY_MS) {
              const fixed = await verifyCounts(uid, tables).catch((e) => {
                console.warn("Row count check failed:", e);
                return null;
              });
              if (fixed) {
                for (const { tbl, rows, mark } of fixed) {
                  tables[tbl] = rows;
                  marks[tbl] = laterMark(marks[tbl], mark);
                }
                checkedAt = now;
              }
            }
            void writeSnapshot(uid, { ...cached, marks, tables, checkedAt });
            return { profile, tables };
          }
        } catch (e) {
          // Offline (or a table refused): fall back to the full load below, which also works offline.
          console.warn("Quick sync failed:", e);
        }
      }

      // Full download.
      const snaps = await Promise.all(
        // One table being denied (for example after a rules change that
        // hasn't been published yet) shouldn't block the whole app.
        TABLES.map((t) =>
          getDocs(collection(db, "users", uid, t)).catch((e) => {
            console.warn(`Could not load "${t}":`, e);
            return null;
          }),
        ),
      );
      countReads(
        "open-full",
        snaps.reduce((n, s) => n + (s ? readsOf(s) : 0), 0),
      );
      const tables = {} as Record<TableName, Row[]>;
      const marks: SyncSnapshot["marks"] = {};
      const missing: TableName[] = [];
      const oldTombstones: QuerySnapshot["docs"] = [];
      TABLES.forEach((t, i) => {
        const snap = snaps[i];
        if (!snap) missing.push(t);
        marks[t] = null;
        tables[t] = [];
        for (const d of snap?.docs ?? []) {
          const { _u, _del, ...data } = d.data();
          const mark = markOf(_u);
          marks[t] = laterMark(marks[t], mark);
          if (_del) {
            if (mark && now - mark.s * 1000 > TOMBSTONE_TTL_MS) oldTombstones.push(d);
          } else tables[t].push({ ...data, id: d.id } as Row);
        }
      });
      if (missing.length === TABLES.length) {
        throw new Error(t("Missing or insufficient permissions."));
      }
      if (missing.length) console.warn("Tables not loaded:", missing.join(", "));
      const complete = !missing.length && snaps.every((s) => s && !s.metadata.fromCache);
      if (profile && complete) void writeSnapshot(uid, { v: 1, fullAt: now, marks, tables });
      // Tombstones older than a month have done their job (every device fully reloads well before that).
      if (oldTombstones.length) {
        const batch = writeBatch(db);
        oldTombstones.slice(0, 450).forEach((d) => batch.delete(d.ref));
        batch.commit().catch(() => {});
      }
      return { profile, tables };
    },

    async saveProfile(uid, patch) {
      countWrites("settings");
      await setDoc(userDoc(uid), patch, { merge: true });
    },

    async write(uid, ops) {
      // Firestore batches hold up to 500 writes.
      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + 450)) {
          countWrites(`save-${op.table}`);
          // Every write carries the server time (_u) so other devices can fetch just what changed.
          if (op.kind === "set") {
            const { id, ...data } = op.row;
            batch.set(rowDoc(uid, op.table, id), { ...data, _u: serverTimestamp() });
          } else if (op.kind === "update") {
            batch.update(rowDoc(uid, op.table, op.id), { ...op.patch, _u: serverTimestamp() });
          } else {
            // A deleted row becomes an empty tombstone for a while, so other devices notice it's gone.
            batch.set(rowDoc(uid, op.table, op.id), { _del: true, _u: serverTimestamp() });
          }
        }
        await batch.commit();
      }
    },

    async shareCourse(course: SharedCourse) {
      for (let i = 0; i < 5; i++) {
        const code = makeCode();
        const ref = doc(db, "shared", code);
        countReads("share");
        if ((await getDoc(ref)).exists()) continue;
        countWrites("share");
        await setDoc(ref, course);
        return code;
      }
      throw new Error(t("Could not create a share code. Try again."));
    },
    async getSharedCourse(code: string) {
      countReads("share");
      const snap = await getDoc(doc(db, "shared", code.trim().toUpperCase()));
      return snap.exists() ? (snap.data() as SharedCourse) : null;
    },
    async saveWidgetFeed(uid, id, feed) {
      const ref = doc(db, "widget_feeds", id);
      if (feed) await setDoc(ref, { owner: uid, json: JSON.stringify(feed) });
      else await deleteDoc(ref);
    },
    async savePublicProfile(uid, profile, keep = []) {
      const ref = doc(db, "public_profiles", uid);
      if (!profile) return deleteDoc(ref);
      countWrites("friends");
      if (!keep.length) return setDoc(ref, profile);
      const patch: Partial<PublicProfile> = { ...profile };
      for (const k of keep) delete patch[k];
      try {
        await updateDoc(ref, patch);
      } catch (e) {
        if ((e as { code?: string }).code !== "not-found") throw e;
        await setDoc(ref, profile);
      }
    },
    async touchPublicProfile(uid: string, seen: number) {
      // updateDoc fails when there is no profile, so this never brings back a profile you stopped sharing.
      countWrites("online");
      await updateDoc(doc(db, "public_profiles", uid), { seen });
    },
    async getPublicProfiles(uids: string[]) {
      countReads("friends", uids.length);
      const snaps = await Promise.all(uids.map((u) => getDoc(doc(db, "public_profiles", u)).catch(() => null)));
      return snaps.filter((s) => s?.exists()).map((s) => s!.data() as PublicProfile);
    },

    watchPublicProfiles(uids, cb) {
      const latest = new Map<string, PublicProfile | null>();
      const emit = () => cb(uids.map((u) => latest.get(u)).filter((p): p is PublicProfile => !!p));
      const offs = uids.map((u) =>
        friendWatch(u, (p) => {
          latest.set(u, p);
          if (latest.size === uids.length) emit();
        }),
      );
      return () => offs.forEach((off) => off());
    },

    async sendFriendRequest(from, to) {
      // One small note per pair (to_from), so adding someone twice doesn't pile up notes.
      countWrites("friend-requests");
      await setDoc(doc(db, "friend_requests", `${to}_${from}`), { from, to, at: serverTimestamp() });
    },
    async takeFriendRequests(uid) {
      const snap = await getDocs(query(collection(db, "friend_requests"), where("to", "==", uid)));
      countReads("friend-requests", readsOf(snap));
      const from = snap.docs.map((d) => String(d.data().from)).filter(Boolean);
      if (snap.docs.length) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => {});
      }
      return from;
    },

    async createRoom(room: StudyRoom) {
      for (let i = 0; i < 5; i++) {
        const code = makeCode();
        const ref = doc(db, "rooms", code);
        countReads("room");
        if ((await getDoc(ref).catch(() => null))?.exists()) continue;
        countWrites("room-timer");
        await setDoc(ref, room);
        return code;
      }
      throw new Error(t("Could not create a room. Try again."));
    },
    watchRoom(code, cb, onError) {
      const counted = liveReads("room");
      return onSnapshot(
        doc(db, "rooms", code),
        (snap) => {
          counted(snap);
          cb(snap.exists() ? (snap.data() as StudyRoom) : null);
        },
        (e) => onError(e),
      );
    },
    async getRoom(code) {
      countReads("room");
      const snap = await getDocFromServer(doc(db, "rooms", code));
      return snap.exists() ? (snap.data() as StudyRoom) : null;
    },
    async updateRoom(code, patch) {
      countWrites("room-timer");
      await updateDoc(doc(db, "rooms", code), patch);
    },
    async setRoomMember(code, uid, member) {
      countWrites("room-here");
      await updateDoc(doc(db, "rooms", code), { [`members.${uid}`]: member ?? deleteField() });
    },
    async patchRoomMember(code, uid, patch) {
      // The transaction would keep trying for a while first.
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("Offline");
      const ref = doc(db, "rooms", code);
      const fields = Object.entries(patch).map(([k, v]) => [
        `members.${uid}.${k}`,
        v === undefined ? deleteField() : v,
      ]);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        countReads("room");
        if (!(snap.data() as StudyRoom | undefined)?.members[uid]) return;
        countWrites("room-here");
        tx.update(ref, Object.fromEntries(fields));
      });
    },
    async advanceRoom(code, expectedEndsAt, patch) {
      const ref = doc(db, "rooms", code);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        countReads("room");
        if (!snap.exists() || (snap.data() as StudyRoom).ends_at !== expectedEndsAt) return;
        countWrites("room-timer");
        tx.update(ref, patch);
      });
    },
    async deleteRoom(code) {
      await deleteDoc(doc(db, "rooms", code));
    },
    // On your own (private) user document, so it needs no new database rules.
    watchRoomMe(uid, cb, onError) {
      const counted = liveReads("room-me");
      return onSnapshot(
        userDoc(uid),
        (snap) => {
          counted(snap);
          cb((snap.data()?.room_me as RoomMe | undefined) ?? null);
        },
        (e) => onError(e),
      );
    },
    async changeRoomMe(uid, change) {
      // The transaction would keep trying for a while first.
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("Offline");
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userDoc(uid));
        countReads("room-me");
        const next = change((snap.data()?.room_me as RoomMe | undefined) ?? null);
        if (!next) return;
        countWrites("room-me");
        tx.update(userDoc(uid), { room_me: next });
      });
    },
    async saveRoomMe(uid, me) {
      countWrites("room-me");
      await updateDoc(userDoc(uid), { room_me: me });
    },

    async getUsage(days) {
      // This browser's own counts first, so what you just did is in it.
      await sendUsage();
      countReads("usage", days.length);
      const snaps = await Promise.all(days.map((d) => getDocFromServer(doc(db, "usage", d))));
      return snaps.map((s, i) => {
        const v = s.data() as Partial<UsageDay> | undefined;
        return { day: days[i], r: v?.r ?? {}, w: v?.w ?? {} };
      });
    },

    async getKairosTest(uid) {
      countReads("kairos");
      const snap = await getDocFromServer(doc(db, "kairos_testers", uid));
      return snap.exists() ? kairosTest(snap) : null;
    },
    async saveKairosTest(uid, email) {
      countWrites("kairos");
      const ref = doc(db, "kairos_testers", uid);
      if (email) await setDoc(ref, { email, at: serverTimestamp() });
      else await deleteDoc(ref);
    },
    async listKairosTests() {
      const snap = await getDocsFromServer(collection(db, "kairos_testers"));
      countReads("kairos", readsOf(snap));
      return snap.docs
        .map((d) => ({ uid: d.id, push: (d.data().push as KairosTester["push"]) ?? null, ...kairosTest(d) }))
        .sort((a, b) => a.at - b.at);
    },
    async inviteKairos(uids, link) {
      for (let i = 0; i < uids.length; i += 450) {
        const batch = writeBatch(db);
        for (const uid of uids.slice(i, i + 450))
          batch.update(doc(db, "kairos_testers", uid), { status: "invited", link, push: "due" });
        countWrites("kairos", Math.min(450, uids.length - i));
        await batch.commit();
      }
    },

    reauthKind() {
      const u = auth.currentUser;
      if (!u) return "none";
      return u.providerData.some((p) => p.providerId === "google.com") ? "google" : "password";
    },

    async deleteAccount(uid, { password, sharedCodes }) {
      const u = auth.currentUser;
      if (!u || u.uid !== uid) throw new Error(t("Not signed in."));
      // Firebase only deletes a login that signed in recently, so confirm it's you first.
      if (u.providerData.some((p) => p.providerId === "google.com")) {
        await reauthenticateWithPopup(u, new GoogleAuthProvider());
      } else {
        if (!password) throw new Error(t("Enter your password to confirm."));
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? "", password));
      }
      // Then remove the data (while the rules still let you), and finally the login.
      for (const t of TABLES) {
        const snap = await getDocs(collection(db, "users", uid, t)).catch(() => null);
        if (!snap) continue;
        for (let i = 0; i < snap.docs.length; i += 450) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await Promise.all(sharedCodes.map((c) => deleteDoc(doc(db, "shared", c)).catch(() => {})));
      await deleteDoc(doc(db, "public_profiles", uid)).catch(() => {});
      await deleteDoc(doc(db, "kairos_testers", uid)).catch(() => {});
      await deleteDoc(userDoc(uid));
      await clearSnapshot(uid);
      await deleteUser(u);
    },
  };
}
