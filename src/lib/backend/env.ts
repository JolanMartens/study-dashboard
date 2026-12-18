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

// App Check: proves requests come from this website and not from a script that copied the config above.
// The site key comes from Google Cloud console > Security > reCAPTCHA (a "Website" key with your domains).
// Leave it empty to skip App Check (local development, demo mode, or before you set it up).
export const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY ?? "";
// Local testing with App Check on: set this to 1, open the app, copy the debug token it prints in the browser
// console and add it in Firebase console > App Check > Apps > Manage debug tokens. Never set it in Vercel.
export const appCheckDebug = process.env.NEXT_PUBLIC_APPCHECK_DEBUG === "1";
