"use client";

import { useEffect, useState } from "react";
import { Copy, Send } from "lucide-react";
import { AppHeader, closeScreen } from "@/components/mobile/kit";
import { getBackend } from "@/lib/backend";
import { useData } from "@/lib/data";
import { dateLocale, t } from "@/lib/i18n";
import { KAIROS_JOIN_URL, isPlayLink, type KairosTester } from "@/lib/kairos";
import { useIsPhone } from "@/lib/useIsPhone";

/*
 * Everyone who signed up for the Kairos test, for the site's owner only (the database rules check admins/{uid}).
 * Only reachable by its address. See README › Kairos testers.
 */

export default function KairosPage() {
  const isPhone = useIsPhone();
  const { user, profile, setProfile } = useData();
  const [list, setList] = useState<KairosTester[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set()); // people you unticked
  const [again, setAgain] = useState<Set<string>>(new Set()); // people who have the link already, ticked to resend
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getBackend()
      .listKairosTests()
      .then((l) => live && setList(l))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const url = (link ?? profile?.kairos_link ?? KAIROS_JOIN_URL).trim();
  const on = (p: KairosTester) => (p.status === "waiting" ? !off.has(p.uid) : again.has(p.uid));
  const picked = (list ?? []).filter(on);
  const flip = (p: KairosTester) => {
    const set = p.status === "waiting" ? setOff : setAgain;
    set((s) => {
      const next = new Set(s);
      if (!next.delete(p.uid)) next.add(p.uid);
      return next;
    });
  };
  const state = (p: KairosTester) =>
    p.status === "waiting"
      ? t("Waiting")
      : p.push === "sent"
        ? t("Link sent, with notification")
        : p.push === "none"
          ? t("Link is in the app (no notifications)")
          : t("Link sent, notification on its way");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(picked.map((p) => p.email).join(", "));
      setMsg(t("Copied. Paste them in the Play Console."));
    } catch {
      setMsg(t("Couldn't copy. Select the addresses below instead."));
    }
  };
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const ids = picked.map((p) => p.uid);
      await getBackend().inviteKairos(ids, url);
      setProfile({ kairos_link: url });
      setList((l) => l!.map((p) => (ids.includes(p.uid) ? { ...p, status: "invited", link: url, push: "due" } : p)));
      setAgain(new Set());
      setMsg(t("Done. The notifications go out within about 5 minutes."));
    } catch {
      setMsg(t("That didn't work. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      {isPhone && <AppHeader title={t("Kairos testers")} back={closeScreen} />}
      {!isPhone && <h1 className="page-title mb-4 text-3xl font-bold">{t("Kairos testers")}</h1>}
      {failed ? (
        <div className="card p-5 text-sm">
          <p>{t("Only the owner of studydough can see this page.")}</p>
          <p className="mt-2 text-muted">
            {t(
              "Is that you? Publish the newest security rules in Firebase, then make a document in Firestore with this path (it can stay empty):",
            )}
          </p>
          <code className="mt-2 block rounded bg-hover px-2 py-1.5 break-all select-all">admins/{user?.uid}</code>
        </div>
      ) : !list ? (
        <p className="text-sm text-muted">{t("Loading…")}</p>
      ) : (
        <>
          <section className="card mb-4 p-5 text-sm">
            <h2 className="mb-2 font-semibold">{t("1. Add them in the Play Console")}</h2>
            <p className="mb-3 text-muted">
              {t("Copy the addresses and paste them into the email list of your closed test, then save.")}
            </p>
            <button className="btn" disabled={!picked.length} onClick={copy}>
              <Copy size={14} /> {t("Copy email addresses ({n})", { n: picked.length })}
            </button>
          </section>
          <section className="card mb-4 p-5 text-sm">
            <h2 className="mb-2 font-semibold">{t("2. Send the install link")}</h2>
            <p className="mb-3 text-muted">
              {t(
                "Check that this is the link testers use to join (Play Console › your closed test › Testers › How testers join your test). They get it in the app and as a notification.",
              )}
            </p>
            <input
              className="input mb-3 w-full"
              type="url"
              aria-label={t("Install link")}
              placeholder={KAIROS_JOIN_URL}
              value={link ?? profile?.kairos_link ?? KAIROS_JOIN_URL}
              onChange={(e) => setLink(e.target.value)}
            />
            <button className="btn btn-primary" disabled={busy || !picked.length || !isPlayLink(url)} onClick={send}>
              <Send size={14} /> {t("Send the link ({n})", { n: picked.length })}
            </button>
            {url && !isPlayLink(url) && (
              <p className="mt-2 text-xs text-danger">{t("It has to start with https://play.google.com/")}</p>
            )}
          </section>
          {msg && (
            <p className="mb-4 text-sm" role="status">
              {msg}
            </p>
          )}
          <section className="card text-sm">
            {!list.length && <p className="p-5 text-muted">{t("Nobody signed up yet.")}</p>}
            <ul className="divide-y divide-line">
              {list.map((p) => (
                <li key={p.uid}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <input type="checkbox" checked={on(p)} onChange={() => flip(p)} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-all">{p.email}</span>
                      <span className="text-xs text-muted">{state(p)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {new Date(p.at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
