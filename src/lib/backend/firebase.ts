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
  getDocsFromServer,
  getCountFromServer,
  initializeFirestore,
  query,
  serverTimestamp,
  Timestamp,
  where,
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
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { appCheckDebug, firebaseConfig, recaptchaSiteKey, useEmulator } from "./env";
import { nextModel } from "../smartPlan";
import {
  TABLES,
  type Backend,
  type PlannerModel,
  type PublicProfile,
  type Row,
  type SharedCourse,
  type StudyRoom,
  type TableName,
} from "./types";
import { clearSnapshot, laterMark, readSnapshot, writeSnapshot, type SyncMark, type SyncSnapshot } from "./syncCache";
import { t } from "@/lib/i18n";

/**
 * Every few days the copy in this browser is checked against the database: per table we ask only for the
 * number of rows (an aggregation, about 1 read per 1,000 rows), and download a table again only when the
 * numbers differ. That replaces the old "download everything every 3 days".
 */
const CHECK_EVERY_MS = 3 * 24 * 3600 * 1000;
/** Still download everything once a month, which also clears out old tombstones. */
const FULL_LOAD_EVERY_MS = 30 * 24 * 3600 * 1000;
/** Deleted rows stay behind as tombstones this long, so every device sees the delete. */
const TOMBSTONE_TTL_MS = 30 * 24 * 3600 * 1000;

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
  feed.off = onSnapshot(
    doc(friendDb, "public_profiles", uid),
    (snap) => {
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
 *   rooms/{code}                -> a study room with a shared focus timer (anyone signed in with the code)
 * See firestore.rules for the security rules.
 */
/** The server time stored in a row's _u, if any. */
function markOf(u: unknown): SyncMark | null {
  return u instanceof Timestamp ? { s: u.seconds, n: u.nanoseconds } : null;
}

export function createFirebaseBackend(): Backend {
  const fresh = !getApps().length;
  const app = fresh ? initializeApp(firebaseConfig) : getApp();
  // App Check before anything talks to Firebase, so every request (sign-in included) carries a token.
  // reCAPTCHA Enterprise runs invisibly: no puzzles for real people. Once enforced in the Firebase console,
  // requests without a valid token (scripts using the public config) are refused.
  if (fresh && recaptchaSiteKey && !useEmulator && typeof window !== "undefined") {
    if (appCheckDebug) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }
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

  const userDoc = (uid: string) => doc(db, "users", uid);
  /*
   * Shared areas (share codes, rooms, friend notes, planner samples) are rate limited by the security rules:
   * each write there must stamp limits/{uid}.<kind> with the server time in the same batch, and the rules
   * refuse the stamp if the previous one is too recent. See firestore.rules.
   */
  const slowDown = (e: unknown): never => {
    if ((e as { code?: string })?.code === "permission-denied")
      throw new Error(t("Too fast. Wait a few seconds and try again."));
    throw e;
  };
  /**
   * Writes to a shared area together with its rate-limit stamp. If that's refused, it tries once without the
   * stamp, so this code also works while the database still has the older rules (they don't know limits/).
   * With the new rules that second try is refused too, and you get "Too fast".
   */
  const withTicket = async (kind: "share" | "room" | "friend", write: (b: ReturnType<typeof writeBatch>) => void) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error(t("Not signed in."));
    const b = writeBatch(db);
    write(b);
    b.set(doc(db, "limits", uid), { [kind]: serverTimestamp() }, { merge: true });
    try {
      await b.commit();
    } catch (e) {
      if ((e as { code?: string })?.code !== "permission-denied") throw e;
      const legacy = writeBatch(db);
      write(legacy);
      await legacy.commit().catch(slowDown);
    }
  };
  const rowDoc = (uid: string, table: TableName, id: string) => doc(db, "users", uid, table, id);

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
    async idToken() {
      return (await auth.currentUser?.getIdToken()) ?? null;
    },
    async signOut() {
      // Don't leave a copy of your data in this browser after signing out.
      if (auth.currentUser) await clearSnapshot(auth.currentUser.uid);
      await signOut(auth);
    },

    async loadAll(uid) {
      /**
       * Compares each table in this browser's copy with the database by counting rows (live rows = all rows
       * minus tombstones). Tables that differ are downloaded again. Returns the replaced tables.
       */
      const verifyCounts = async (uid: string, tables: Record<TableName, Row[]>) => {
        const counts = await Promise.all(
          TABLES.map(async (tbl) => {
            const col = collection(db, "users", uid, tbl);
            const [all, dead] = await Promise.all([
              getCountFromServer(col),
              getCountFromServer(query(col, where("_del", "==", true))),
            ]);
            return all.data().count - dead.data().count;
          }),
        );
        const wrong = TABLES.filter((tbl, i) => counts[i] !== (tables[tbl]?.length ?? 0));
        if (wrong.length) console.info("Re-downloading tables that drifted:", wrong.join(", "));
        return Promise.all(
          wrong.map(async (tbl) => {
            const snap = await getDocsFromServer(collection(db, "users", uid, tbl));
            let mark: SyncMark | null = null;
            const rows: Row[] = [];
            for (const d of snap.docs) {
              const { _u, _del, ...data } = d.data();
              mark = laterMark(mark, markOf(_u));
              if (!_del) rows.push({ ...data, id: d.id } as Row);
            }
            return [tbl, rows, mark] as const;
          }),
        );
      };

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
                where("_u", ">=", m ? new Timestamp(m.s, m.n) : new Timestamp(0, 0)),
              ),
            );
          }),
        );
        return { cached, snaps };
      });
      // Handled below; this only keeps an early failure from being reported as unhandled.
      quickP.catch(() => {});

      const profileSnap = await profileP;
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
                for (const [tbl, rows, mark] of fixed) {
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
      await setDoc(userDoc(uid), patch, { merge: true });
    },

    async write(uid, ops) {
      // Firestore batches hold up to 500 writes.
      for (let i = 0; i < ops.length; i += 450) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + 450)) {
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
        if ((await getDoc(ref)).exists()) continue;
        await withTicket("share", (b) => b.set(ref, course));
        return code;
      }
      throw new Error(t("Could not create a share code. Try again."));
    },
    async getSharedCourse(code: string) {
      const snap = await getDoc(doc(db, "shared", code.trim().toUpperCase()));
      return snap.exists() ? (snap.data() as SharedCourse) : null;
    },
    async savePublicProfile(uid: string, profile: PublicProfile | null) {
      const ref = doc(db, "public_profiles", uid);
      if (profile) await setDoc(ref, profile);
      else await deleteDoc(ref);
    },
    async getPublicProfiles(uids: string[]) {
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
      await withTicket("friend", (b) =>
        b.set(doc(db, "friend_requests", `${to}_${from}`), { from, to, at: serverTimestamp() }),
      );
    },
    async takeFriendRequests(uid) {
      const snap = await getDocs(query(collection(db, "friend_requests"), where("to", "==", uid)));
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
        if ((await getDoc(ref).catch(() => null))?.exists()) continue;
        await withTicket("room", (b) => b.set(ref, room));
        return code;
      }
      throw new Error(t("Could not create a room. Try again."));
    },
    watchRoom(code, cb, onError) {
      return onSnapshot(
        doc(db, "rooms", code),
        (snap) => cb(snap.exists() ? (snap.data() as StudyRoom) : null),
        (e) => onError(e),
      );
    },
    async updateRoom(code, patch) {
      await updateDoc(doc(db, "rooms", code), patch);
    },
    async setRoomMember(code, uid, member) {
      await updateDoc(doc(db, "rooms", code), { [`members.${uid}`]: member ?? deleteField() });
    },
    async advanceRoom(code, expectedEndsAt, patch) {
      const ref = doc(db, "rooms", code);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists() || (snap.data() as StudyRoom).ends_at !== expectedEndsAt) return;
        tx.update(ref, patch);
      });
    },
    async deleteRoom(code) {
      await deleteDoc(doc(db, "rooms", code));
    },

    async getPlannerModel() {
      const snap = await getDoc(doc(db, "planner_model", "global")).catch(() => null);
      return snap?.exists() ? (snap.data() as PlannerModel) : null;
    },
    async contributePlanner(sample, delta) {
      // At most one contribution a minute (the rules check the limits stamp); a skipped one is harmless.
      const uid = auth.currentUser?.uid;
      if ((!sample && !delta) || !uid) return;
      const ref = doc(db, "planner_model", "global");
      const run = (withStamp: boolean) =>
        runTransaction(db, async (tx) => {
          const snap = delta ? await tx.get(ref) : null;
          if (sample) tx.set(doc(collection(db, "planner_samples")), sample);
          if (delta) {
            const prev = snap?.exists() ? (snap.data() as PlannerModel) : null;
            tx.set(ref, nextModel(prev, delta));
          }
          if (withStamp) tx.set(doc(db, "limits", uid), { planner: serverTimestamp() }, { merge: true });
        });
      // Without the stamp only works on the older rules (see withTicket).
      await run(true).catch(() => run(false).catch(() => {}));
    },

    reauthKind() {
      const u = auth.currentUser;
      if (!u) return "none";
      return u.providerData.some((p) => p.providerId === "google.com") ? "google" : "password";
    },

    async deleteAccount(uid, { password, sharedCodes, afterReauth }) {
      const u = auth.currentUser;
      if (!u || u.uid !== uid) throw new Error(t("Not signed in."));
      // Firebase only deletes a login that signed in recently, so confirm it's you first.
      if (u.providerData.some((p) => p.providerId === "google.com")) {
        await reauthenticateWithPopup(u, new GoogleAuthProvider());
      } else {
        if (!password) throw new Error(t("Enter your password to confirm."));
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? "", password));
      }
      // Your pictures (stored outside the database) first: this needs your login, which is deleted last.
      await afterReauth?.();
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
      await deleteDoc(doc(db, "limits", uid)).catch(() => {});
      await deleteDoc(userDoc(uid));
      await clearSnapshot(uid);
      await deleteUser(u);
    },
  };
}
