"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Check, ExternalLink, Sparkles } from "lucide-react";
import { getBackend } from "@/lib/backend";
import { useData } from "@/lib/data";
import { t } from "@/lib/i18n";
import { KAIROS_STORE_URL, isEmail, isPlayLink, kairosPush, type KairosTest } from "@/lib/kairos";
import { currentPush, localTimeZone, pushSupport, subscribePush } from "@/lib/push";
import { Modal } from "../ui";
import { useTimer } from "./TimerProvider";

/** The Kairos row in the break popup: sign up for the closed test, or see how far your sign-up is. */
export function KairosRow() {
  const { user, profile, setProfile } = useData();
  // undefined: still loading; "off": the newest database rules aren't published yet, so signing up can't work.
  const [test, setTest] = useState<KairosTest | null | undefined | "off">(undefined);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    let live = true;
    getBackend()
      .getKairosTest(uid)
      .then((v) => live && setTest(v))
      .catch(() => live && setTest("off"));
    return () => {
      live = false;
    };
  }, [uid]);

  // The popup can be full already: bring the part that just opened into view.
  const part = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) part.current?.scrollIntoView({ block: "nearest" });
  }, [open, test]);

  const value = email ?? profile?.kairos_email ?? user?.email ?? "";
  const save = async (to: string | null) => {
    if (!uid) return;
    if (to !== null && !isEmail(to)) return setErr(t("That doesn't look like an email address."));
    if (!navigator.onLine) return setErr(t("That didn't work. Check your connection and try again."));
    setBusy(true);
    setErr(null);
    try {
      await getBackend().saveKairosTest(uid, to);
      setProfile({ kairos_email: to, kairos_seen: false });
      setTest(to === null ? null : { email: to, at: Date.now(), status: "waiting", link: null });
      setOpen(to !== null);
    } catch {
      setErr(t("That didn't work. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const signedUp = test && test !== "off" ? test : null;
  const invited = signedUp?.status === "invited" && isPlayLink(signedUp.link);
  return (
    <div className="px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="font-medium">Kairos</span>
        <span className="text-xs text-muted">Android</span>
        {test === "off" || test === undefined ? (
          <span className="ml-auto text-xs text-muted">{t("In closed testing")}</span>
        ) : (
          <button
            className="ml-auto text-sm font-medium text-accent hover:underline"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {invited ? t("Install") : signedUp ? t("You're on the list") : t("Join the test")}
          </button>
        )}
      </div>
      {open && test !== "off" && (
        <div ref={part} className="mt-2 scroll-mb-8 border-t border-line pt-3">
          {invited ? (
            <KairosInstall test={signedUp} />
          ) : signedUp ? (
            <>
              <p className="flex gap-2">
                <Check size={16} className="mt-0.5 shrink-0 text-accent" />
                <span className="min-w-0 break-words">
                  {t("You signed up with {email}. You'll get the install link here once you're added.", {
                    email: signedUp.email,
                  })}
                </span>
              </p>
              <NotifyMe />
              <button className="mt-3 text-xs text-muted hover:underline" disabled={busy} onClick={() => save(null)}>
                {t("Take me off the list")}
              </button>
            </>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                save(value.trim());
              }}
            >
              <p className="mb-3 text-muted">
                {t(
                  "Kairos is made by the maker of studydough and isn't public yet. Leave the email address of the Google account you use in the Play Store. Once you're added as a tester, you get the link to install it.",
                )}
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  className="input min-w-0 flex-1"
                  autoComplete="email"
                  aria-label={t("Google account email")}
                  placeholder={t("Google account email")}
                  value={value}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button className="btn btn-primary shrink-0" disabled={busy || !value.trim()}>
                  {busy ? t("One moment…") : t("Sign up")}
                </button>
              </div>
              <p className="mt-2 text-xs text-muted">
                {t("Only used to add you to the test on Google Play. Take it back here at any time.")}
              </p>
            </form>
          )}
          {err && (
            <p className="mt-2 text-xs text-danger" role="alert">
              {err}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Turns on notifications on this device, if it can and doesn't have them yet. */
function NotifyMe() {
  const { profile, setProfile } = useData();
  const [here, setHere] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    currentPush()
      .then((s) => live && setHere(s?.endpoint ?? null))
      .catch(() => live && setHere(null));
    return () => {
      live = false;
    };
  }, []);
  const subs = profile?.push_subs ?? [];
  if (here === undefined) return null;
  if (subs.length)
    return <p className="mt-2 text-muted">{t("You also get a notification, because you have those turned on.")}</p>;
  if (pushSupport() !== "ok") return null;
  return (
    <>
      <button
        className="btn mt-3 text-sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(false);
          try {
            const sub = await subscribePush();
            if (sub) setProfile({ ...kairosPush(subs, sub), tz: localTimeZone() });
            else setErr(true);
          } catch {
            setErr(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Bell size={14} /> {busy ? t("One moment…") : t("Notify me on this device")}
      </button>
      {err && (
        <p className="mt-2 text-xs text-danger" role="alert">
          {t("Notifications are blocked for this site. Allow them in your browser or phone settings, then try again.")}
        </p>
      )}
    </>
  );
}

/** How to install it once you're a tester. */
function KairosInstall({ test }: { test: KairosTest }) {
  return (
    <>
      <ol className="mb-3 list-decimal space-y-1 pl-5">
        <li>{t("On your Android phone, open the link with the Google account {email}.", { email: test.email })}</li>
        <li>{t("Accept to become a tester.")}</li>
        <li>
          {t("Then install Kairos from")}{" "}
          <a className="text-accent underline" href={KAIROS_STORE_URL} target="_blank" rel="noopener noreferrer">
            Google Play
          </a>
          .
        </li>
      </ol>
      <a
        className="btn btn-primary justify-center"
        href={isPlayLink(test.link) ? test.link : undefined}
        target="_blank"
        rel="noopener noreferrer"
      >
        <ExternalLink size={14} /> {t("Open the install link")}
      </a>
    </>
  );
}

/** Once, when you signed up and the link is there: the notification opens the app, which shows this. */
export function KairosReady() {
  const { user, profile, setProfile } = useData();
  const { focusMode } = useTimer();
  const [test, setTest] = useState<KairosTest | null>(null);
  const uid = user?.uid;
  const waiting = !!profile?.kairos_email && !profile.kairos_seen;
  useEffect(() => {
    if (!uid || !waiting) return;
    let live = true;
    getBackend()
      .getKairosTest(uid)
      .then((v) => live && setTest(v))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [uid, waiting]);
  if (!waiting || focusMode || test?.status !== "invited" || !isPlayLink(test.link)) return null;
  // One popup at a time: first the ones about new features.
  if (!profile.history_seen) return null;
  return (
    <Modal
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={18} className="shrink-0 text-accent" /> {t("You can install Kairos now")}
        </span>
      }
      label={t("You can install Kairos now")}
      onClose={() => setProfile({ kairos_seen: true })}
      width={420}
    >
      <div className="text-sm">
        <KairosInstall test={test} />
        <p className="mt-3 text-xs text-muted">{t("You also find this in the QR code popup on your break.")}</p>
      </div>
    </Modal>
  );
}
