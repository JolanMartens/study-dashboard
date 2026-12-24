"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  Flame,
  MoreHorizontal,
  RefreshCw,
  Timer,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Help, MenuItem, Popover } from "@/components/ui";
import { askConfirm } from "@/components/Dialogs";
import { useData } from "@/lib/data";
import { getBackend, type PublicProfile } from "@/lib/backend";
import { formatMinutes, freshFriendStats, minutesOn, streak, studyTasks, weekMinutes, withLiveTime } from "@/lib/stats";
import { todayISO } from "@/lib/dates";
import { isInRoom, isOnline, isRoomTimerUnknown, isStudying, withLiveRoom } from "@/lib/presence";
import { isSharing } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { useRoom } from "@/components/social/Room";
import { StudyRoomCard } from "@/components/social/StudyRoomCard";
import { dateLocale, t } from "@/lib/i18n";

function Avatar({ p, size = 36 }: { p: { name: string; photoURL: string | null }; size?: number }) {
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

/** What a friend is doing right now, for the "Studying right now" chips and their card. */
function activity(
  p: PublicProfile,
  now: number,
): { kind: "timer" | "room"; text: string; course: string | null; resting: boolean } | null {
  const sinceMins = (ms: number) => Math.max(0, Math.floor((now - ms) / 60000));
  const studyingText = (mins: number) =>
    mins < 1 ? t("Just started") : t("{formatMinutes} studying", { formatMinutes: formatMinutes(mins) });
  if (isStudying(p, now))
    return {
      kind: "timer",
      text: studyingText(sinceMins(new Date(p.studying!.since).getTime())),
      course: p.studying!.course,
      resting: false,
    };
  if (!isInRoom(p, now)) return null;
  const r = p.inRoom!;
  const room = t("In study room {name}", { name: r.name });
  if (!r.away && isRoomTimerUnknown(p, now)) return { kind: "room", text: room, course: r.course, resting: false };
  if (r.away) return { kind: "room", text: `${room} · ${t("on a break")}`, course: null, resting: true };
  if (r.phase === "break" && r.running)
    return { kind: "room", text: `${room} · ${t("on a break")}`, course: null, resting: true };
  if (!r.running || r.since === null)
    return { kind: "room", text: `${room} · ${t("timer paused")}`, course: r.course, resting: true };
  return {
    kind: "room",
    text: `${room} · ${studyingText(sinceMins(r.since)).toLowerCase()}`,
    course: r.course,
    resting: false,
  };
}

type Status = { text: string; resting: boolean };
type StudyRow = { f: PublicProfile; course: string | null; resting: boolean; status: Status | null };
type StudyGroup = { key: string; room: string | null; code: string | null; status: Status | null; people: StudyRow[] };

/**
 * Friends studying now, grouped: one group per study room, then everyone on their own timer. A room's time is the
 * same for everyone in it, so it's on the group; a row only has a status of its own (own timer, personal break).
 */
function studyGroups(list: PublicProfile[], now: number): StudyGroup[] {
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
  for (const g of groups) g.people.sort((x, y) => x.f.name.localeCompare(y.f.name));
  return groups;
}

/** The time, "on a break" or "timer paused", for a study room or one person. */
function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${status.resting ? "" : "bg-hover text-text"}`}
      style={status.resting ? { background: "var(--st-mastered-bg)", color: "var(--st-mastered-fg)" } : undefined}
    >
      {status.text}
    </span>
  );
}

export default function FriendsPage() {
  const { user, profile, setProfile, addFriend, removeFriend, sessions, tasks, contexts, blocks, live } = useData();
  const { room, code: myRoom, joinPublic } = useRoom();
  const [joining, setJoining] = useState(false);
  const [joinMsg, setJoinMsg] = useState<{ text: string; inRoom: boolean } | null>(null);
  const [profiles, setFriends] = useState<PublicProfile[]>([]);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const friends = profiles.map((f) => withLiveRoom(f, room, now));
  const friendKey = (profile?.friends ?? []).join(",");
  const sharing = isSharing(profile);

  const refresh = useCallback(async () => {
    setNow(Date.now());
    const ids = friendKey ? friendKey.split(",") : [];
    if (!ids.length) return setFriends([]);
    setFriends(await getBackend().getPublicProfiles(ids));
  }, [friendKey]);

  // Live: a friend's invite to their study room shows up within a second or two.
  useEffect(() => {
    const ids = friendKey ? friendKey.split(",") : [];
    if (!ids.length) {
      const t = setTimeout(() => setFriends([]), 0);
      return () => clearTimeout(t);
    }
    return getBackend().watchPublicProfiles(ids, (list) => {
      setFriends(list);
      setNow(Date.now());
    });
  }, [friendKey]);
  // Keeps "studying right now" honest as time passes.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const add = async () => {
    setMsg(null);
    const found = await addFriend(code);
    if (found) {
      setMsg(
        t("Added {name}. You show up on their Friends tab too, the next time they open the app.", { name: found.name }),
      );
      setCode("");
    } else setMsg(t("No one found with that code. Ask them to turn on sharing on their Friends page first."));
  };

  // Removing a friend always asks first. They aren't told, and you can add them again with their code.
  const confirmRemove = async (uid: string, name: string | null) => {
    const ok = await askConfirm(
      name ? t("Remove {name} from your friends?", { name: name }) : t("Remove this friend?"),
      {
        body: t(
          "You'll stop seeing their progress and they won't be told. You can add them again later with their friend code.",
        ),
        ok: t("Remove"),
        danger: true,
      },
    );
    if (ok) removeFriend(uid);
  };
  // Friends who turned sharing off don't show as a card, so they can only be managed from this list.
  const hidden = (profile?.friends ?? []).filter((id) => !friends.some((f) => f.uid === id));

  const me = {
    uid: user?.uid ?? "me",
    name: t("You"),
    photoURL: user?.photoURL ?? null,
    weekMinutes: weekMinutes(sessions),
    todayMinutes: minutesOn(sessions, todayISO()),
    live,
    streak: streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days,
  };
  const board = [withLiveTime(me, now), ...friends.map((f) => withLiveTime(freshFriendStats(f), now))].sort(
    (a, b) => b.weekMinutes - a.weekMinutes,
  );
  const studyingNow = friends.filter((f) => activity(f, now));

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center gap-2">
        <h1 className="page-title text-3xl font-bold">{t("Friends")}</h1>
        <div className="flex-1" />
        <Popover
          width={360}
          align="right"
          trigger={({ toggle, open }) => (
            <button className={`btn btn-primary text-sm ${open ? "brightness-110" : ""}`} onClick={toggle}>
              <UserPlus size={14} /> {t("Add friend")} <ChevronDown size={13} />
            </button>
          )}
        >
          {() => (
            <div className="flex flex-col gap-3 p-3 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={sharing}
                  onChange={(e) => setProfile({ share_profile: e.target.checked })}
                />
                <span className="font-medium">{t("Share my progress with friends")}</span>
                <Help more={t("Turn it off any time and it disappears.")}>
                  {t(
                    "Friends who have your code can see your name, whether you're studying right now, your study time and streak, and how far you are with the chapters and lessons of each course, and your upcoming exams (you can turn those off under Share on the Exams page). Never your tasks or notes.",
                  )}
                </Help>
              </label>
              {user && (
                <div>
                  <div className="mb-1 text-xs text-muted">{t("Your friend code")}</div>
                  <div className="flex items-center gap-2 rounded-lg bg-hover px-2.5 py-1.5">
                    <code className="min-w-0 flex-1 truncate font-mono text-xs select-all">{user.uid}</code>
                    <button
                      className="btn py-0.5 text-xs"
                      onClick={() => {
                        navigator.clipboard?.writeText(user.uid);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      }}
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? t("Copied") : t("Copy")}
                    </button>
                  </div>
                  {!sharing && (
                    <p className="mt-1 text-xs text-muted">
                      {t("Turn on sharing above so friends who add you can see you.")}
                    </p>
                  )}
                </div>
              )}
              <div>
                <div className="mb-1 text-xs text-muted">{t("Add a friend")}</div>
                <div className="flex gap-2">
                  <input
                    className="input py-1"
                    placeholder={t("Paste their friend code")}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && add()}
                  />
                  <button className="btn btn-primary py-1" onClick={add} disabled={!code.trim()}>
                    {t("Add")}
                  </button>
                </div>
                {msg ? (
                  <p className="mt-1.5 text-xs text-muted">{msg}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-muted">
                    {t("One code is enough: they get you back automatically.")}
                  </p>
                )}
              </div>
              {hidden.length > 0 && (
                <div>
                  <div className="mb-1 text-xs text-muted">{t("Not sharing right now")}</div>
                  {hidden.map((id) => (
                    <div key={id} className="flex items-center gap-2 py-0.5">
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{id}</code>
                      <button className="btn py-0.5 text-xs" onClick={() => confirmRemove(id, null)}>
                        <UserMinus size={13} /> {t("Remove")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Popover>
        <button className="btn text-sm" onClick={refresh} title={t("Refresh")}>
          <RefreshCw size={14} /> {t("Refresh")}
        </button>
      </div>

      <StudyRoomCard friends={friends} sharing={sharing} />

      {/* Studying now: grouped by study room (and one group for own timers), one tidy row per person. */}
      {studyingNow.length > 0 && (
        <section className="card mb-6 p-5">
          <h2 className="mb-3 font-semibold">{t("Studying right now")}</h2>
          <div className="flex flex-col gap-4">
            {studyGroups(studyingNow, now).map((g) => (
              <div key={`${g.key}|${g.code ?? ""}`}>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted">
                  {g.room ? <Users size={12} /> : <Timer size={12} />}
                  <span className="truncate">{g.room ?? t("On their own timer")}</span>
                  <span className="shrink-0 tabular-nums">· {g.people.length}</span>
                  <span className="flex-1" />
                  {g.code && g.code !== myRoom && (
                    <button
                      className="relative shrink-0 rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-fg after:absolute after:-inset-1.5 hover:brightness-110 disabled:opacity-60 aria-disabled:bg-hover aria-disabled:text-muted aria-disabled:hover:brightness-100"
                      disabled={joining}
                      aria-disabled={!!myRoom}
                      title={myRoom ? t("Leave your room first") : t("Join {name}", { name: g.room ?? "" })}
                      onClick={async () => {
                        // One room at a time. It stays clickable, so on a phone you also get to know why.
                        if (myRoom) return setJoinMsg({ text: t("Leave your room first"), inRoom: true });
                        setJoining(true);
                        setJoinMsg(null);
                        const ok = await joinPublic(g.code!);
                        setJoining(false);
                        if (!ok) setJoinMsg({ text: t("That room is closed or private now."), inRoom: false });
                      }}
                    >
                      {t("Join")}
                    </button>
                  )}
                  {g.status && <StatusPill status={g.status} />}
                </div>
                <div className="divide-y divide-line rounded-lg border border-line">
                  {g.people.map(({ f, course, resting, status }) => (
                    <div key={f.uid} className="flex items-center gap-3 px-3 py-2">
                      <span className="relative shrink-0">
                        <Avatar p={f} size={30} />
                        <span
                          className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--surface)] ${resting ? "" : "animate-pulse"}`}
                          style={{ background: resting ? "var(--st-mastered)" : "var(--st-ready)" }}
                        />
                      </span>
                      <span className="w-32 shrink-0 truncate text-sm font-medium sm:w-40" title={f.name}>
                        {f.name}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted" title={course ?? undefined}>
                        {course ?? (resting ? "" : t("Focusing"))}
                      </span>
                      {status && <StatusPill status={status} />}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {joinMsg && (!joinMsg.inRoom || myRoom) && <p className="mt-3 text-sm text-muted">{joinMsg.text}</p>}
        </section>
      )}

      {/* Leaderboard */}
      <section className="card mb-6 p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <Trophy size={16} color="var(--st-mastered)" /> {t("This week")}
        </h2>
        {board.map((p, i) => (
          <div key={p.uid} className="flex items-center gap-2 border-b border-line py-2 last:border-0 sm:gap-3">
            <span className="w-6 text-center text-sm font-semibold tabular-nums text-muted">{i + 1}</span>
            <Avatar p={p} size={30} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate ${p.name === "You" ? "font-semibold" : ""}`}>{p.name}</span>
              <span className="block text-xs text-muted sm:hidden">
                {t("today {formatMinutes}", { formatMinutes: formatMinutes(p.todayMinutes) })}
              </span>
            </span>
            <span className="flex items-center gap-1 text-xs text-muted" title={t("Streak")}>
              <Flame size={13} color="var(--st-mastered)" /> {p.streak}
            </span>
            <span className="hidden w-20 text-right text-xs text-muted sm:inline">
              {t("today {formatMinutes}", { formatMinutes: formatMinutes(p.todayMinutes) })}
            </span>
            <span className="w-16 text-right font-semibold tabular-nums sm:w-20">{formatMinutes(p.weekMinutes)}</span>
          </div>
        ))}
        {friends.length === 0 && (
          <p className="mt-2 text-sm text-muted">{t("Add a friend with their code to compare study time.")}</p>
        )}
      </section>

      {/* Friends' progress */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {friends.map((f) => (
          <FriendCard
            key={f.uid}
            f={f}
            now={now}
            onCopy={() => navigator.clipboard?.writeText(f.uid)}
            onRemove={() => confirmRemove(f.uid, f.name)}
          />
        ))}
      </div>
    </div>
  );
}

/** The ⋯ menu on a friend's card. */
function FriendMenu({ onCopy, onRemove }: { onCopy: () => void; onRemove: () => void }) {
  return (
    <Popover
      width={190}
      align="right"
      trigger={({ toggle, open }) => (
        <button
          className={`icon-btn ${open ? "bg-hover text-text" : ""}`}
          title={t("Friend options")}
          aria-label={t("Friend options")}
          onClick={toggle}
        >
          <MoreHorizontal size={16} />
        </button>
      )}
    >
      {(close) => (
        <>
          <MenuItem
            onClick={() => {
              onCopy();
              close();
            }}
          >
            <Copy size={14} /> {t("Copy friend code")}
          </MenuItem>
          <MenuItem
            danger
            onClick={() => {
              close();
              onRemove();
            }}
          >
            <UserMinus size={14} /> {t("Remove friend…")}
          </MenuItem>
        </>
      )}
    </Popover>
  );
}

const DAY_MS = 86_400_000;

/** "Active today 13:45", "Last active Sat 13:45", or a date once it's more than a week ago. */
function lastActive(iso: string, now: number) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const time = at.toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });
  if (todayISO(at) === todayISO(new Date(now))) return t("Active today {time}", { time: time });
  if (now - at.getTime() < 6 * DAY_MS)
    return t("Last active {v} {time}", { v: at.toLocaleDateString(dateLocale(), { weekday: "short" }), time: time });
  return t("Last active {v}", { v: at.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }) });
}

/** Whole days from today to an ISO date. */
function daysUntil(date: string) {
  const a = new Date(todayISO() + "T12:00").getTime();
  const b = new Date(date + "T12:00").getTime();
  return Math.round((b - a) / DAY_MS);
}

/** One thin progress bar: gold for mastered / reviewed, green for ready / done, the rest is the track. */
function ProgressBar({ gold, green, total }: { gold: number; green: number; total: number }) {
  const pct = (n: number) => `${total > 0 ? Math.min(100, (n / total) * 100) : 0}%`;
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-hover">
      <div style={{ width: pct(gold), background: "var(--st-mastered)" }} />
      <div style={{ width: pct(green), background: "var(--st-ready)" }} />
    </div>
  );
}

function Metric({
  label,
  gold,
  green,
  total,
  title,
}: {
  label: string;
  gold: number;
  green: number;
  total: number;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2.5 text-[11px] text-muted" title={title}>
      <span className="w-14 shrink-0">{label}</span>
      <div className="min-w-0 flex-1">
        <ProgressBar gold={gold} green={green} total={total} />
      </div>
      <span className="w-11 shrink-0 text-right tabular-nums">
        <span className={gold + green >= total ? "font-medium text-text" : ""}>{gold + green}</span>/{total}
      </span>
    </div>
  );
}

const EXAMS_SHOWN = 3;

/** A friend's card: who they are, what they're up to, their next exams, and how far each course is. */
function FriendCard({
  f,
  now,
  onCopy,
  onRemove,
}: {
  f: PublicProfile;
  now: number;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const [allExams, setAllExams] = useState(false);
  const doing = activity(f, now);
  const online = !doing && isOnline(f, now);
  const today = todayISO();
  const exams = (f.exams ?? [])
    .filter((e) => e.date >= today)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const shownExams = allExams ? exams : exams.slice(0, EXAMS_SHOWN);
  const next = exams[0] ? daysUntil(exams[0].date) : null;

  return (
    <section className="card flex flex-col p-0">
      {/* Who */}
      <div className="flex items-center gap-3 p-4 pb-3">
        <span className="relative shrink-0">
          <Avatar p={f} size={40} />
          {(doing || online) && (
            <span
              className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--surface)] bg-[var(--st-ready)]"
              title={doing ? t("Studying now") : t("Online")}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{f.name}</div>
          {doing ? (
            <div
              className="flex min-w-0 items-center gap-1 text-xs"
              style={{ color: "var(--st-ready-fg)" }}
              title={doing.course ? `${doing.text} · ${doing.course}` : doing.text}
            >
              <span className={`font-medium ${doing.kind === "room" ? "truncate" : "shrink-0"}`}>{doing.text}</span>
              {/* In a room the line is long already: the course is in the tooltip. */}
              {doing.course && doing.kind === "timer" && <span className="truncate opacity-80">· {doing.course}</span>}
            </div>
          ) : online ? (
            <div className="truncate text-xs font-medium" style={{ color: "var(--st-ready-fg)" }}>
              {t("Online")}
            </div>
          ) : (
            <div className="truncate text-xs text-muted">{lastActive(f.updated_at, now)}</div>
          )}
        </div>
        {f.streak > 0 && (
          <span
            className="flex shrink-0 items-center gap-1 rounded-full bg-hover px-2 py-0.5 text-xs font-medium tabular-nums"
            title={t("{streak}-day streak", { streak: f.streak })}
          >
            <Flame size={12} color="var(--st-mastered)" /> {f.streak}
          </span>
        )}
        <FriendMenu onCopy={onCopy} onRemove={onRemove} />
      </div>

      {/* Exams */}
      {exams.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
            <CalendarClock size={12} /> {t("Exams")}
            <span className="flex-1" />
            {next !== null && (
              <span
                className="rounded-full px-1.5 py-px text-[10px] font-semibold tracking-normal normal-case"
                style={
                  next <= 7
                    ? { background: "var(--st-todo-bg)", color: "var(--st-todo-fg)" }
                    : { background: "var(--hover)" }
                }
              >
                {next === 0
                  ? t("Next one today")
                  : next === 1
                    ? t("Next one tomorrow")
                    : t("Next in {next} days", { next: next })}
              </span>
            )}
          </div>
          <ul className="flex flex-col">
            {shownExams.map((e, i) => {
              // Older profiles don't send the icon: borrow it from their course with the same name.
              const icon = e.icon || f.courses.find((c) => c.name === e.course)?.icon;
              const d = new Date(e.date + "T12:00");
              return (
                <li key={e.date + e.course + i} className="flex items-center gap-2.5 py-1 text-sm">
                  <span className="w-12 shrink-0 text-xs tabular-nums text-muted">
                    {d.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                  </span>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    {icon && <Icon value={icon} size={13} className="shrink-0 text-muted" />}
                    <span className="truncate" title={e.course}>
                      {e.course}
                    </span>
                  </span>
                  {e.time && <span className="shrink-0 text-xs tabular-nums text-muted">{e.time}</span>}
                </li>
              );
            })}
          </ul>
          {exams.length > EXAMS_SHOWN && (
            <button className="mt-1 text-xs text-muted hover:text-text" onClick={() => setAllExams((v) => !v)}>
              {allExams ? t("Show fewer") : t("+{v} more", { v: exams.length - EXAMS_SHOWN })}
            </button>
          )}
        </div>
      )}

      {/* Courses */}
      <div className="flex flex-col gap-3 border-t border-line px-4 py-3.5">
        {f.term && <div className="-mb-1 text-[11px] font-medium tracking-wide text-muted uppercase">{f.term}</div>}
        {f.courses.length === 0 && <p className="text-sm text-muted">{t("No courses yet.")}</p>}
        {f.courses.map((c) => {
          const hasChapters = c.total > 0;
          const hasLessons = !!c.lessons && c.lessons.total > 0;
          const done =
            (hasChapters && c.ready + c.mastered >= c.total ? 1 : 0) +
            (hasLessons && c.lessons!.done + c.lessons!.reviewed >= c.lessons!.total ? 1 : 0);
          const complete = done > 0 && done === Number(hasChapters) + Number(hasLessons);
          return (
            <div key={c.name}>
              <div className="mb-1 flex items-start gap-2 text-sm">
                <Icon value={c.icon} size={14} className="mt-[3px] shrink-0" />
                <span className="line-clamp-2 min-w-0 flex-1 leading-snug font-medium" title={c.name}>
                  {c.name}
                </span>
                {complete && (
                  <Check size={14} className="mt-[3px] shrink-0" color="var(--st-ready)" aria-label={t("Done")} />
                )}
              </div>
              {hasChapters || hasLessons ? (
                <div className="flex flex-col gap-1 pl-[22px]">
                  {hasChapters && (
                    <Metric
                      label={t("Chapters")}
                      gold={c.mastered}
                      green={c.ready}
                      total={c.total}
                      title={t("{mastered} mastered, {ready} ready, {v} to do", {
                        mastered: c.mastered,
                        ready: c.ready,
                        v: c.total - c.ready - c.mastered,
                      })}
                    />
                  )}
                  {hasLessons && (
                    <Metric
                      label={t("Lessons")}
                      gold={c.lessons!.reviewed}
                      green={c.lessons!.done}
                      total={c.lessons!.total}
                      title={t("{reviewed} reviewed, {done} done, {v} to go", {
                        reviewed: c.lessons!.reviewed,
                        done: c.lessons!.done,
                        v: c.lessons!.total - c.lessons!.done - c.lessons!.reviewed,
                      })}
                    />
                  )}
                </div>
              ) : (
                <p className="pl-[22px] text-[11px] text-muted">{t("Nothing to track yet")}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
