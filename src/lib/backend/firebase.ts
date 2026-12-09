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
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
  deleteDoc,
  deleteField,
  onSnapshot,
  runTransaction,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import type { Profile } from "../types";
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

/** Short, easy-to-type share codes (no 0/O or 1/I). */
export function makeCode(len = 6) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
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
export function createFirebaseBackend(): Backend {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db: Firestore = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  const userDoc = (uid: string) => doc(db, "users", uid);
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
    async signOut() {
      await signOut(auth);
    },

    async loadAll(uid) {
      const [profileSnap, ...snaps] = await Promise.all([
        getDoc(userDoc(uid)),
        // One table being denied (for example after a rules change that
        // hasn't been published yet) shouldn't block the whole app.
        ...TABLES.map((t) =>
          getDocs(collection(db, "users", uid, t)).catch((e) => {
            console.warn(`Could not load "${t}":`, e);
            return null;
          }),
        ),
      ]);
      const tables = {} as Record<TableName, Row[]>;
      const missing: TableName[] = [];
      TABLES.forEach((t, i) => {
        const snap = snaps[i];
        if (!snap) missing.push(t);
        tables[t] = snap ? snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Row) : [];
      });
      if (missing.length === TABLES.length) {
        throw new Error("Missing or insufficient permissions.");
      }
      if (missing.length) console.warn("Tables not loaded:", missing.join(", "));
      const profile = profileSnap.exists() ? (profileSnap.data() as Profile) : null;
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
          if (op.kind === "set") {
            const { id, ...data } = op.row;
            batch.set(rowDoc(uid, op.table, id), data);
          } else if (op.kind === "update") {
            batch.update(rowDoc(uid, op.table, op.id), op.patch);
          } else {
            batch.delete(rowDoc(uid, op.table, op.id));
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
        await setDoc(ref, course);
        return code;
      }
      throw new Error("Could not create a share code. Try again.");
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
        onSnapshot(
          doc(db, "public_profiles", u),
          (snap) => {
            latest.set(u, snap.exists() ? (snap.data() as PublicProfile) : null);
            if (latest.size === uids.length) emit();
          },
          () => {
            latest.set(u, null);
            if (latest.size === uids.length) emit();
          },
        ),
      );
      return () => offs.forEach((off) => off());
    },

    async createRoom(room: StudyRoom) {
      for (let i = 0; i < 5; i++) {
        const code = makeCode();
        const ref = doc(db, "rooms", code);
        if ((await getDoc(ref).catch(() => null))?.exists()) continue;
        await setDoc(ref, room);
        return code;
      }
      throw new Error("Could not create a room. Try again.");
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

    reauthKind() {
      const u = auth.currentUser;
      if (!u) return "none";
      return u.providerData.some((p) => p.providerId === "google.com") ? "google" : "password";
    },

    async deleteAccount(uid, { password, sharedCodes }) {
      const u = auth.currentUser;
      if (!u || u.uid !== uid) throw new Error("Not signed in.");
      // Firebase only deletes a login that signed in recently, so confirm it's you first.
      if (u.providerData.some((p) => p.providerId === "google.com")) {
        await reauthenticateWithPopup(u, new GoogleAuthProvider());
      } else {
        if (!password) throw new Error("Enter your password to confirm.");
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
      await deleteDoc(userDoc(uid));
      await deleteUser(u);
    },
  };
}
