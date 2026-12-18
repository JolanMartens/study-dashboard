"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  Flame,
  Link2,
  MoreHorizontal,
  RefreshCw,
  Trophy,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { Help, MenuItem, Popover } from "@/components/ui";
import { askConfirm } from "@/components/Dialogs";
import { useData } from "@/lib/data";
import { getBackend, type PublicProfile } from "@/lib/backend";
import { formatMinutes, freshFriendStats, minutesOn, streak, studyTasks, weekMinutes } from "@/lib/stats";
import { todayISO } from "@/lib/dates";
import { isSharing } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { StudyRoomCard } from "@/components/social/StudyRoomCard";
import { useRoom } from "@/components/social/Room";
import { inviteLink, takeParam } from "@/lib/site";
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

function isStudying(p: PublicProfile, now: number) {
  return !!p.studying && new Date(p.studying.until).getTime() > now;
}

export default function FriendsPage() {
  const { user, profile, setProfile, addFriend, removeFriend, sessions, tasks, contexts, blocks } = useData();
  const [friends, setFriends] = useState<PublicProfile[]>([]);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<false | "code" | "link">(false);
  const room = useRoom();
  // Invite links: /f/<code> adds a friend, /r/<code> joins their study room (see inviteLink).
  const linkHandled = useRef(false);
  useEffect(() => {
    if (linkHandled.current || !user) return;
    linkHandled.current = true;
    const friend = takeParam("add");
    const roomCode = takeParam("room");
    if (friend && friend !== user.uid)
      addFriend(friend).then((found) =>
        setMsg(
          found
            ? t("Added {name}. You show up on their Friends tab too, the next time they open the app.", {
                name: found.name,
              })
            : t("No one found with that code. Ask them to turn on sharing on their Friends page first."),
        ),
      );
    if (roomCode)
      room.join(roomCode).then((ok) => !ok && setMsg(t("That room doesn't exist anymore. Ask for a new link.")));
  }, [user, addFriend, room]);
  const [now, setNow] = useState(() => Date.now());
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
    streak: streak(sessions, studyTasks(tasks, contexts), 1, true, blocks).days,
  };
  const board = [me, ...friends.map((f) => freshFriendStats(f))].sort((a, b) => b.weekMinutes - a.weekMinutes);
  const studyingNow = friends.filter((f) => isStudying(f, now));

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
                    "Friends who have your code can see your name, whether you're studying right now, your study time and streak, and how far you are with the chapters and lessons of each course. Never your tasks or notes.",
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
                        setCopied("code");
                        setTimeout(() => setCopied(false), 1500);
                      }}
                    >
                      {copied === "code" ? <Check size={13} /> : <Copy size={13} />}{" "}
                      {copied === "code" ? t("Copied") : t("Copy")}
                    </button>
                  </div>
                  <button
                    className="btn mt-1.5 w-full justify-center py-1 text-xs"
                    title={t("Friends who open this link add you right away (after signing in)")}
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteLink("f", user.uid));
                      setCopied("link");
                      setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    {copied === "link" ? <Check size={13} /> : <Link2 size={13} />}{" "}
                    {copied === "link" ? t("Link copied") : t("Copy invite link")}
                  </button>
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

      {/* Studying now */}
      {studyingNow.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 font-semibold">{t("Studying right now")}</h2>
          <div className="flex flex-wrap gap-2">
            {studyingNow.map((f) => {
              // How long they've been at it since they started their Pomodoro or stopwatch.
              const mins = Math.max(0, Math.floor((now - new Date(f.studying!.since).getTime()) / 60000));
              return (
                <div key={f.uid} className="card flex items-center gap-3 px-3 py-2">
                  <span className="relative">
                    <Avatar p={f} size={32} />
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 animate-pulse rounded-full border-2 border-[var(--surface)] bg-[var(--st-ready)]" />
                  </span>
                  <span className="text-sm">
                    <span className="font-medium">{f.name}</span>
                    <span className="block text-xs text-muted">
                      {f.studying!.course ?? t("Focusing")} ·{" "}
                      {mins < 1
                        ? t("just started")
                        : t("{formatMinutes} studying", { formatMinutes: formatMinutes(mins) })}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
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
  const studying = isStudying(f, now);
  const mins = studying ? Math.max(0, Math.floor((now - new Date(f.studying!.since).getTime()) / 60000)) : 0;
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
          {studying && (
            <span
              className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--surface)] bg-[var(--st-ready)]"
              title={t("Studying now")}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{f.name}</div>
          {studying ? (
            <div className="flex min-w-0 items-center gap-1 text-xs" style={{ color: "var(--st-ready-fg)" }}>
              <span className="shrink-0 font-medium">
                {mins < 1 ? t("Just started") : t("{formatMinutes} studying", { formatMinutes: formatMinutes(mins) })}
              </span>
              {f.studying!.course && <span className="truncate opacity-80">· {f.studying!.course}</span>}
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
