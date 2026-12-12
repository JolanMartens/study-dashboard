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
import { Icon } from "@/components/Icon";
import { StudyRoomCard } from "@/components/social/StudyRoomCard";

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
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const friendKey = (profile?.friends ?? []).join(",");
  const sharing = !!profile?.share_profile;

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
      setMsg(`Added ${found.name}. You show up on their Friends tab too, the next time they open the app.`);
      setCode("");
    } else setMsg("No one found with that code. Ask them to turn on sharing on their Friends page first.");
  };

  // Removing a friend always asks first. They aren't told, and you can add them again with their code.
  const confirmRemove = async (uid: string, name: string | null) => {
    const ok = await askConfirm(name ? `Remove ${name} from your friends?` : "Remove this friend?", {
      body: "You'll stop seeing their progress and they won't be told. You can add them again later with their friend code.",
      ok: "Remove",
      danger: true,
    });
    if (ok) removeFriend(uid);
  };
  // Friends who turned sharing off don't show as a card, so they can only be managed from this list.
  const hidden = (profile?.friends ?? []).filter((id) => !friends.some((f) => f.uid === id));

  const me = {
    uid: user?.uid ?? "me",
    name: "You",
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
        <h1 className="page-title text-3xl font-bold">Friends</h1>
        <div className="flex-1" />
        <Popover
          width={360}
          align="right"
          trigger={({ toggle, open }) => (
            <button className={`btn btn-primary text-sm ${open ? "brightness-110" : ""}`} onClick={toggle}>
              <UserPlus size={14} /> Add friend <ChevronDown size={13} />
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
                <span className="font-medium">Share my progress with friends</span>
                <Help more="Turn it off any time and it disappears.">
                  Friends who have your code can see your name, whether you&apos;re studying right now, your study time
                  and streak, and how far you are with the chapters and lessons of each course. Never your tasks or
                  notes.
                </Help>
              </label>
              {user && (
                <div>
                  <div className="mb-1 text-xs text-muted">Your friend code</div>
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
                      {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  {!sharing && (
                    <p className="mt-1 text-xs text-muted">Turn on sharing above so friends who add you can see you.</p>
                  )}
                </div>
              )}
              <div>
                <div className="mb-1 text-xs text-muted">Add a friend</div>
                <div className="flex gap-2">
                  <input
                    className="input py-1"
                    placeholder="Paste their friend code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && add()}
                  />
                  <button className="btn btn-primary py-1" onClick={add} disabled={!code.trim()}>
                    Add
                  </button>
                </div>
                {msg ? (
                  <p className="mt-1.5 text-xs text-muted">{msg}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-muted">One code is enough: they get you back automatically.</p>
                )}
              </div>
              {hidden.length > 0 && (
                <div>
                  <div className="mb-1 text-xs text-muted">Not sharing right now</div>
                  {hidden.map((id) => (
                    <div key={id} className="flex items-center gap-2 py-0.5">
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{id}</code>
                      <button className="btn py-0.5 text-xs" onClick={() => confirmRemove(id, null)}>
                        <UserMinus size={13} /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Popover>
        <button className="btn text-sm" onClick={refresh} title="Refresh">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <StudyRoomCard friends={friends} sharing={sharing} />

      {/* Studying now */}
      {studyingNow.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 font-semibold">Studying right now</h2>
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
                      {f.studying!.course ?? "Focusing"} ·{" "}
                      {mins < 1 ? "just started" : `${formatMinutes(mins)} studying`}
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
          <Trophy size={16} color="var(--st-mastered)" /> This week
        </h2>
        {board.map((p, i) => (
          <div key={p.uid} className="flex items-center gap-2 border-b border-line py-2 last:border-0 sm:gap-3">
            <span className="w-6 text-center text-sm font-semibold tabular-nums text-muted">{i + 1}</span>
            <Avatar p={p} size={30} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate ${p.name === "You" ? "font-semibold" : ""}`}>{p.name}</span>
              <span className="block text-xs text-muted sm:hidden">today {formatMinutes(p.todayMinutes)}</span>
            </span>
            <span className="flex items-center gap-1 text-xs text-muted" title="Streak">
              <Flame size={13} color="var(--st-mastered)" /> {p.streak}
            </span>
            <span className="hidden w-20 text-right text-xs text-muted sm:inline">
              today {formatMinutes(p.todayMinutes)}
            </span>
            <span className="w-16 text-right font-semibold tabular-nums sm:w-20">{formatMinutes(p.weekMinutes)}</span>
          </div>
        ))}
        {friends.length === 0 && (
          <p className="mt-2 text-sm text-muted">Add a friend with their code to compare study time.</p>
        )}
      </section>

      {/* Friends' progress */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {friends.map((f) => (
          <section key={f.uid} className="card p-4">
            <div className="mb-3 flex items-center gap-3">
              <Avatar p={f} />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.name}</div>
                <div className="text-xs text-muted">
                  {isStudying(f, now)
                    ? "🟢 Studying now"
                    : `Last active ${new Date(f.updated_at).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}`}
                </div>
              </div>
              <FriendMenu
                onCopy={() => navigator.clipboard?.writeText(f.uid)}
                onRemove={() => confirmRemove(f.uid, f.name)}
              />
            </div>
            {(f.exams ?? []).filter((e) => e.date >= todayISO()).length > 0 && (
              <div className="mb-3 rounded-md p-2" style={{ background: "var(--st-todo-bg)" }}>
                <div
                  className="mb-1 flex items-center gap-1 text-xs font-semibold"
                  style={{ color: "var(--st-todo-fg)" }}
                >
                  <CalendarClock size={12} /> Upcoming exams
                </div>
                {(f.exams ?? [])
                  .filter((e) => e.date >= todayISO())
                  .map((e) => {
                    // Older profiles don't send the icon: borrow it from their course with the same name.
                    const icon = e.icon || f.courses.find((c) => c.name === e.course)?.icon;
                    return (
                      <div key={e.date + e.course} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {icon && <Icon value={icon} size={12} className="shrink-0" />}
                          <span className="truncate">{e.course}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted">
                          {new Date(e.date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                          {e.time && ` · ${e.time}`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
            {f.courses.length === 0 && <p className="text-sm text-muted">No courses yet.</p>}
            {f.courses.map((c) => {
              const todo = c.total - c.ready - c.mastered;
              return (
                <div key={c.name} className="mb-2 text-sm">
                  <div className="mb-0.5 flex items-center gap-1.5">
                    <Icon value={c.icon} size={13} />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="text-xs tabular-nums text-muted">
                      {c.ready + c.mastered}/{c.total}
                    </span>
                  </div>
                  <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-hover">
                    {c.mastered > 0 && (
                      <div
                        style={{
                          flexGrow: c.mastered,
                          background: "var(--st-mastered)",
                        }}
                      />
                    )}
                    {c.ready > 0 && (
                      <div
                        style={{
                          flexGrow: c.ready,
                          background: "var(--st-ready)",
                        }}
                      />
                    )}
                    {todo > 0 && <div style={{ flexGrow: todo, background: "var(--hover)" }} />}
                  </div>
                  {c.lessons && c.lessons.total > 0 && (
                    <div className="mt-1 flex items-center gap-1.5" title="Lessons done or reviewed">
                      <span className="w-12 shrink-0 text-[10px] text-muted uppercase">Lessons</span>
                      <div className="flex h-1.5 flex-1 gap-[2px] overflow-hidden rounded-full bg-hover">
                        {c.lessons.reviewed > 0 && (
                          <div style={{ flexGrow: c.lessons.reviewed, background: "var(--st-mastered)" }} />
                        )}
                        {c.lessons.done > 0 && (
                          <div style={{ flexGrow: c.lessons.done, background: "var(--st-ready)" }} />
                        )}
                        {c.lessons.total - c.lessons.done - c.lessons.reviewed > 0 && (
                          <div
                            style={{
                              flexGrow: c.lessons.total - c.lessons.done - c.lessons.reviewed,
                              background: "var(--hover)",
                            }}
                          />
                        )}
                      </div>
                      <span className="text-[10px] tabular-nums text-muted">
                        {c.lessons.done + c.lessons.reviewed}/{c.lessons.total}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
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
          title="Friend options"
          aria-label="Friend options"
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
            <Copy size={14} /> Copy friend code
          </MenuItem>
          <MenuItem
            danger
            onClick={() => {
              close();
              onRemove();
            }}
          >
            <UserMinus size={14} /> Remove friend…
          </MenuItem>
        </>
      )}
    </Popover>
  );
}
