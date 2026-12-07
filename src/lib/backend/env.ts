export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

// Demo mode runs the whole app in the browser with sample data, no Firebase.
export const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
// For local testing against the Firebase emulators (firebase emulators:start).
export const useEmulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1";
export const isConfigured = isDemo || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
