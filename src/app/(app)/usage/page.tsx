"use client";

import { useEffect, useState } from "react";
import { getBackend, type TableName } from "@/lib/backend";
import { usageDay, type UsageCounts, type UsageDay } from "@/lib/usage";
import { AppHeader, closeScreen } from "@/components/mobile/kit";
import { useIsPhone } from "@/lib/useIsPhone";
import { dateLocale, t } from "@/lib/i18n";

/* Which features read and write the most, for everyone together (see lib/usage.ts). Only reachable by its address. */

const RANGES = [
  { id: "today", label: t("Today"), from: 0, to: 1 },
  { id: "yesterday", label: t("Yesterday"), from: 1, to: 2 },
  { id: "week", label: t("7 days"), from: 0, to: 7 },
] as const;

const TABLE_NAMES: Record<TableName, string> = {
  contexts: t("contexts"),
  years: t("years"),
  terms: t("semesters"),
  courses: t("courses"),
  chapters: t("chapters"),
  tasks: t("tasks"),
  widgets: t("widgets"),
  sessions: t("study time"),
  images: t("pictures"),
  exams: t("exams"),
  blocks: t("planner blocks"),
  lessons: t("lessons"),
};

const NAMES: Record<string, string> = {
  "open-profile": t("Opening the app: your profile"),
  "open-changes": t("Opening the app: what changed"),
  "open-full": t("Opening the app: full download"),
  "open-check": t("Opening the app: check every 3 days"),
  friends: t("Friends: live updates and your summary"),
  online: t('"I\'m online" signals'),
  "friend-requests": t("Friend requests"),
  room: t("Study rooms: live updates"),
  "room-here": t('Study rooms: "I\'m here" signals'),
  "room-timer": t("Study rooms: timer"),
  "room-me": t("Study rooms: your timeline and break"),
  share: t("Shared courses and exams"),
  settings: t("Settings and profile"),
  kairos: t("Kairos test sign-ups"),
  usage: t("This page and its counts"),
  ...Object.fromEntries(Object.entries(TABLE_NAMES).map(([k, what]) => [`save-${k}`, t("Saving: {what}", { what })])),
};

function sum(days: UsageDay[], kind: "r" | "w") {
  const out: UsageCounts = {};
  for (const d of days) for (const [k, n] of Object.entries(d[kind])) out[k] = (out[k] ?? 0) + n;
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
}

function Sources({ title, rows }: { title: string; rows: [string, number][] }) {
  const total = rows.reduce((n, [, v]) => n + v, 0);
  const nr = (n: number) => n.toLocaleString(dateLocale());
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-2xl font-bold tabular-nums">{nr(total)}</span>
      </div>
      {!rows.length && <p className="text-sm text-muted">{t("Nothing counted yet.")}</p>}
      <ul className="space-y-3">
        {rows.map(([k, n]) => (
          <li key={k} className="text-sm">
            <div className="mb-1 flex justify-between gap-3">
              <span>{NAMES[k] ?? k}</span>
              <span className="shrink-0 tabular-nums text-muted">
                {nr(n)} · {Math.round((n / total) * 100)}%
              </span>
            </div>
            <div
              className="h-2 rounded-full"
              style={{ background: "color-mix(in srgb, var(--accent) 14%, transparent)" }}
            >
              <div
                className="h-2 rounded-full"
                style={{ width: `${(n / rows[0][1]) * 100}%`, minWidth: 4, background: "var(--accent)" }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function UsagePage() {
  const isPhone = useIsPhone();
  const [days, setDays] = useState<UsageDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[0]);

  useEffect(() => {
    let live = true;
    getBackend()
      .getUsage(Array.from({ length: 7 }, (_, i) => usageDay(i)))
      .then((d) => live && setDays(d))
      .catch((e) => {
        console.warn("Could not load the usage counts:", e);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const shown = days?.slice(range.from, range.to) ?? [];
  return (
    <div className="mx-auto max-w-5xl">
      {isPhone && <AppHeader title={t("Reads and writes")} back={closeScreen} />}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        {!isPhone && <h1 className="page-title text-3xl font-bold">{t("Reads and writes")}</h1>}
        <div className="flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              className={`btn ${range.id === r.id ? "btn-primary" : ""}`}
              aria-pressed={range.id === r.id}
              onClick={() => setRange(r)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-6 text-sm text-muted">
        {t(
          "Where the database use comes from, for everyone together. A day starts at 9:00 in Belgium, when Google's free quota starts again.",
        )}
      </p>
      {failed ? (
        <p className="card p-5 text-sm text-danger">
          {t("Could not load the counts. Are the newest security rules published in Firebase?")}
        </p>
      ) : !days ? (
        <p className="text-sm text-muted">{t("Loading…")}</p>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Sources title={t("Reads")} rows={sum(shown, "r")} />
          <Sources title={t("Writes")} rows={sum(shown, "w")} />
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        {t(
          "An estimate: each browser adds its counts at most once an hour. The exact totals are in Firebase, under Firestore › Usage.",
        )}
      </p>
    </div>
  );
}
