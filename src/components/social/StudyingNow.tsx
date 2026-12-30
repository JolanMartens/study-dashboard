"use client";

/** Who's studying right now, and for how long: the building blocks of the Friends tab and the widget, and the widget. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { useData } from "@/lib/data";
import { getBackend, type PublicProfile } from "@/lib/backend";
import { formatMinutes } from "@/lib/stats";
import { isInRoom, isOnline, isRoomTimerUnknown, isStudying, withLiveRoom } from "@/lib/presence";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { t } from "@/lib/i18n";
import { Field } from "../ui";
import { useTimer } from "../focus/TimerProvider";
import { useWidgetConfig } from "../widgets/FocusWidgets";
import { WidgetTitle } from "../widgets/WidgetTitle";
import { useRoom } from "./Room";

export function Avatar({ p, size = 36 }: { p: { name: string; photoURL: string | null }; size?: number }) {
  if (p.photoURL)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={p.photoURL} alt="" width={size} height={size} className="rounded-full" referrerPolicy="no-referrer" />
    );
  return (
    <span
      className="flex items-center justify-center rounded-full bg-hover font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Their picture with a dot: green and pulsing while they study, amber on a break or while the timer is paused. */
export function StudyFace({ p, resting, size = 30 }: { p: PublicProfile; resting: boolean; size?: number }) {
  return (
    <span className="relative shrink-0">
      <Avatar p={p} size={size} />
      <span
        className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--surface)] ${resting ? "" : "animate-pulse"}`}
        style={{ background: resting ? "var(--st-mastered)" : "var(--st-ready)" }}
      />
    </span>
  );
}

type Status = { text: string; resting: boolean };
type StudyRow = { f: PublicProfile; course: string | null; resting: boolean; status: Status | null };
type StudyGroup = { key: string; room: string | null; code: string | null; status: Status | null; people: StudyRow[] };

/**
 * Friends studying now, grouped: one group per study room, then everyone on their own timer. A room's time is the
 * same for everyone in it, so it's on the group; a row only has a status of its own (own timer, personal break).
 */
export function studyGroups(list: PublicProfile[], now: number): StudyGroup[] {
  const time = (since: number) => {
    const mins = Math.max(0, Math.floor((now - since) / 60000));
    return mins < 1 ? t("just started") : formatMinutes(mins);
  };
  const own: StudyGroup = { key: "own", room: null, code: null, status: null, people: [] };
  const rooms: StudyGroup[] = [];
  // People whose app is open first: their profile has the room's timer as it is now.
  const sorted = [...list].sort((a, b) => Number(isOnline(b, now)) - Number(isOnline(a, now)));
  for (const f of sorted) {
    if (isStudying(f, now)) {
      const s = f.studying!;
      const status = { text: time(new Date(s.since).getTime()), resting: false };
      own.people.push({ f, course: s.course, resting: false, status });
      continue;
    }
    if (!isInRoom(f, now)) continue;
    const r = f.inRoom!;
    const status: Status | null = isRoomTimerUnknown(f, now)
      ? null
      : r.phase === "break" && r.running
        ? { text: t("on a break"), resting: true }
        : !r.running || r.since === null
          ? { text: t("timer paused"), resting: true }
          : { text: time(r.since), resting: false };
    // Two rooms can have the same name: a timer that started at another moment is another room.
    const key = isOnline(f, now) && r.since !== null ? `${r.name}|${r.since}` : null;
    const code = r.code ?? null;
    let g = rooms.find((x) => (x.code && code ? x.code === code : key ? x.key === key : x.room === r.name));
    // The first one is online if anyone is, so a sleeping page can't keep a room public that isn't anymore.
    if (!g) rooms.push((g = { key: key ?? r.name, room: r.name, code, status, people: [] }));
    g.status ??= status;
    g.people.push({
      f,
      course: r.away ? null : r.course,
      resting: r.away || !!status?.resting,
      status: r.away ? { text: t("on a break"), resting: true } : null,
    });
  }
  rooms.sort((x, y) => y.people.length - x.people.length);
  const groups = own.people.length ? [...rooms, own] : rooms;
  for (const g of groups) {
    g.people.sort((x, y) => x.f.name.localeCompare(y.f.name));
    // Everyone here is on their own break: a running room time above them would look like they're still studying.
    if (g.room && g.people.every((p) => p.status?.resting)) g.status = null;
  }
  return groups;
}

/** The time, "on a break" or "timer paused", for a study room or one person. */
export function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${status.resting ? "" : "bg-hover text-text"}`}
      style={status.resting ? { background: "var(--st-mastered-bg)", color: "var(--st-mastered-fg)" } : undefined}
    >
      {status.text}
    </span>
  );
}

/**
 * The "Studying now" widget: friends who are studying, live. Compact shows only their pictures (hover for the rest).
 */
export function StudyingWidget({ widget }: { widget: Widget }) {
  const { profile } = useData();
  const { room } = useRoom();
  const { setFocusMode } = useTimer();
  // Focus mode lies over the page, so a link has to close it.
  const leaveFocus = () => setFocusMode(false);
  const cfg = widget.config as WidgetConfigs["studying"];
  // null until the first answer is in, so it doesn't say "nobody" while it's still loading.
  const [profiles, setProfiles] = useState<PublicProfile[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const key = (profile?.friends ?? []).join(",");

  // The same live updates as the Friends tab: a friend who starts or stops shows up within a second or two.
  useEffect(() => {
    if (!key) return;
    return getBackend().watchPublicProfiles(key.split(","), (list) => {
      setProfiles(list);
      setNow(Date.now());
    });
  }, [key]);
  // The minutes count on in between. This downloads nothing.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);

  const ids = key.split(",");
  const friends = (profiles ?? []).filter((f) => ids.includes(f.uid)).map((f) => withLiveRoom(f, room, now));
  const people = studyGroups(friends, now).flatMap((g) =>
    g.people.map((p) => ({ ...p, room: g.room, status: p.status ?? g.status })),
  );

  const empty = !key ? (
    <Link href="/friends" onClick={leaveFocus} className="block text-sm text-muted hover:text-text">
      {t("Add friends on the Friends tab to see them here.")}
    </Link>
  ) : people.length === 0 ? (
    <p className="text-sm text-muted">{profiles ? t("Nobody is studying right now.") : t("Loading…")}</p>
  ) : null;

  if (cfg.compact)
    return (
      <div className="card px-4 py-3">
        {empty ?? (
          <ul className="flex flex-wrap gap-2.5" aria-label={cfg.title || t("Studying now")}>
            {people.map(({ f, course, resting, status }) => {
              const label = [f.name, status?.text, course].filter(Boolean).join(" · ");
              return (
                <li key={f.uid} className="flex" title={label}>
                  <StudyFace p={f} resting={resting} size={34} />
                  <span className="sr-only">{label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          {cfg.title || t("Studying now")}
          {people.length > 0 && <span className="font-normal text-muted tabular-nums"> · {people.length}</span>}
        </h3>
        <Link href="/friends" onClick={leaveFocus} className="shrink-0 text-xs text-muted hover:text-text">
          {t("Friends")}
        </Link>
      </div>
      {empty ?? (
        <ul className="flex flex-col gap-2.5">
          {people.map(({ f, course, resting, status, room: roomName }) => (
            <li key={f.uid} className="flex items-center gap-3">
              <StudyFace p={f} resting={resting} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium" title={f.name}>
                  {f.name}
                </span>
                {(course || roomName || !resting) && (
                  <span className="flex min-w-0 items-center gap-1 text-xs text-muted">
                    {roomName && <Users size={11} className="shrink-0" />}
                    <span className="truncate">{[roomName, course].filter(Boolean).join(" · ") || t("Focusing")}</span>
                  </span>
                )}
              </span>
              {status && <StatusPill status={status} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function StudyingEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"studying">(widget);
  return (
    <div>
      <WidgetTitle widget={widget} placeholder={t("Studying now")} />
      <Field label={t("Show")}>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              [false, t("Names and time")],
              [true, t("Compact: only pictures")],
            ] as const
          ).map(([compact, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => set({ compact })}
              aria-pressed={!!cfg.compact === compact}
              className={`h-8 rounded-md border text-xs ${!!cfg.compact === compact ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}
