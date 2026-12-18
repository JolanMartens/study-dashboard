"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBackend } from "@/lib/backend";
import { useData } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useT } from "@/lib/useT";

type Mode = "signin" | "signup" | "reset";

// Turns Firebase error codes into plain sentences.
function friendly(e: unknown) {
  const code = (e as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": t("That email and password don't match."),
    "auth/invalid-email": t("That doesn't look like an email address."),
    "auth/user-not-found": t("There's no account with that email."),
    "auth/wrong-password": t("That email and password don't match."),
    "auth/email-already-in-use": t("There's already an account with that email. Try signing in."),
    "auth/weak-password": t("Pick a password of at least 8 characters, with a letter and a number."),
    "auth/password-does-not-meet-requirements": t("Pick a password of at least 8 characters, with a letter and a number."),
    "auth/too-many-requests": t("Too many tries. Wait a minute and try again."),
    "auth/popup-closed-by-user": "",
    "auth/cancelled-popup-request": "",
    "auth/popup-blocked": t("Your browser blocked the Google window. Allow pop-ups for this site and try again."),
    "auth/network-request-failed": t("No connection. Check your internet and try again."),
  };
  if (code in map) return map[code];
  return e instanceof Error ? e.message : t("Something went wrong.");
}

export function LoginForm() {
  // The server renders this page in English: switch to your language right after it loads.
  const t = useT();
  const { user, authReady } = useData();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (authReady && user) {
      // Back to where an invite link pointed (only paths on this site).
      const next = new URLSearchParams(window.location.search).get("next") ?? "/";
      router.replace(next.startsWith("/") && !next.startsWith("//") ? next : "/");
    }
  }, [authReady, user, router]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (e) {
      const msg = friendly(e);
      if (msg) setError(msg);
    }
    setBusy(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = getBackend();
    if (mode === "signin") run(() => b.signInWithEmail(email.trim(), password));
    if (mode === "signup") {
      if (!agreed) return setError(t("Please accept the terms of use and privacy policy to create an account."));
      // Same rule as the password policy in Firebase (Authentication > Settings > Password policy).
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))
        return setError(t("Pick a password of at least 8 characters, with a letter and a number."));
      run(() => b.signUpWithEmail(name.trim(), email.trim(), password));
    }
    if (mode === "reset")
      run(async () => {
        await b.resetPassword(email.trim());
        setInfo(t("If there's an account with that email, a reset link is on its way."));
      });
  };

  return (
    <div>
      <button
        onClick={() => run(() => getBackend().signInWithGoogle())}
        disabled={busy}
        className="btn w-full justify-center py-2.5"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
          <path
            fill="#FFC107"
            d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
          />
          <path
            fill="#FF3D00"
            d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
          />
          <path
            fill="#4CAF50"
            d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
          />
          <path
            fill="#1976D2"
            d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
          />
        </svg>
        {t("Continue with Google")}
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> {t("or with email")} <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2.5">
        {mode === "signup" && (
          <input
            className="input"
            placeholder={t("Your name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <input
          className="input"
          type="email"
          placeholder={t("Email")}
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode !== "reset" && (
          <input
            className="input"
            type="password"
            placeholder={t("Password")}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            minLength={mode === "signup" ? 8 : 6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {mode === "signup" && (
          <label className="flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              required
            />
            <span>
              {t("I'm 13 or older and agree to the")}{" "}
              <Link href="/terms" target="_blank" className="text-accent underline">
                {t("terms of use")}
              </Link>{" "}
              {t("and the")}{" "}
              <Link href="/privacypolicy" target="_blank" className="text-accent underline">
                {t("privacy policy")}
              </Link>
              .
            </span>
          </label>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        {info && <p className="text-sm text-muted">{info}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary justify-center py-2">
          {mode === "signin" ? t("Sign in") : mode === "signup" ? t("Create account") : t("Send reset link")}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        {t("By continuing (also with Google) you agree to the")}{" "}
        <Link href="/privacypolicy" className="underline hover:text-text">
          {t("privacy policy")}
        </Link>
        {t(". No ads, no tracking.")}
      </p>

      <div className="mt-4 flex justify-between text-xs text-muted">
        {mode === "signin" ? (
          <>
            <button className="hover:text-text hover:underline" onClick={() => setMode("signup")}>
              {t("Create an account")}
            </button>
            <button className="hover:text-text hover:underline" onClick={() => setMode("reset")}>
              {t("Forgot password?")}
            </button>
          </>
        ) : (
          <button className="hover:text-text hover:underline" onClick={() => setMode("signin")}>
            {t("← Back to sign in")}
          </button>
        )}
      </div>
    </div>
  );
}
