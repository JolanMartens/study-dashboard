import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  connectAuthEmulator,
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
  type Firestore,
} from "firebase/firestore";
import type { Profile } from "../types";
import { firebaseConfig, useEmulator } from "./env";
import { TABLES, type Backend, type Row, type TableName } from "./types";

/*
 * Data layout in Firestore (each user only ever touches their own branch):
 *   users/{uid}                 -> profile (theme, active term, columns)
 *   users/{uid}/{table}/{id}    -> tasks, courses, chapters, years, terms, contexts, widgets
 * See firestore.rules for the security rules.
 */
export function createFirebaseBackend(): Backend {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db: Firestore = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  const userDoc = (uid: string) => doc(db, "users", uid);
  const rowDoc = (uid: string, table: TableName, id: string) => doc(db, "users", uid, table, id);

  return {
    onAuth(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(u ? { uid: u.uid, email: u.email, name: u.displayName, photoURL: u.photoURL } : null),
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
        ...TABLES.map((t) => getDocs(collection(db, "users", uid, t))),
      ]);
      const tables = {} as Record<TableName, Row[]>;
      TABLES.forEach((t, i) => {
        tables[t] = snaps[i].docs.map((d) => ({ ...d.data(), id: d.id }) as Row);
      });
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
  };
}
