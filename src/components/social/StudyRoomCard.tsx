"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Coffee,
  Copy,
  DoorOpen,
  EyeOff,
  Expand,
  Maximize2,
  Pause,
  Play,
  Send,
  Settings2,
  SkipForward,
  Square,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { RoomRing, RoomStopwatchRing, useRoom } from "./Room";
import { RoomTaskPicker } from "./RoomTask";
import { MenuItem, Popover } from "../ui";
import { askConfirm } from "../Dialogs";
import { useData } from "@/lib/data";
import type { PublicProfile } from "@/lib/backend";
import { isSharing } from "@/lib/types";
import { t } from "@/lib/i18n";

function Face({ p }: { p: { name: string; photoURL: string | null } }) {
  if (p.photoURL)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={p.photoURL} alt="" width={28} height={28} className="rounded-full" referrerPolicy="no-referrer" />
    );
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-hover text-xs font-semibold">
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Start, join and run a study room (shared focus timer) on the Friends tab. */
export function StudyRoomCard({ friends = [], sharing = false }: { friends?: PublicProfile[]; sharing?: boolean }) {
  const r = useRoom();
  const { user, profile, setProfile } = useData();
  // Friends who invited you to a room they're in right now.
  const invites = friends.filter((f) => f.room && user && f.room.to.includes(user.uid) && f.room.code !== r.code);
  const [name, setName] = useState("");
  const [focus, setFocus] = useState(50);
  const [brk, setBrk] = useState(10);
  const [mode, setMode] = useState<"pomodoro" | "free">("pomodoro");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [big, setBig] = useState(false);

  const doJoin = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setMsg(null);
    const ok = await r.join(code);
    setBusy(false);
    if (!ok) setMsg(t("No room with that code. Check it, or ask your friend for a new one."));
    else setCode("");
  };

  const inviteList = invites.length > 0 && (
    <div className="mb-4 flex flex-col gap-2">
      {invites.map((f) => (
        <div
          key={f.uid}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
          style={{ background: "color-mix(in srgb, var(--accent) 10%, var(--surface))" }}
        >
          <Face p={f} />
          <span className="flex-1">
            <b>{f.name}</b> {t("invited you to")} <b>{f.room!.name}</b>
          </span>
          <button
            className="btn btn-primary py-1 text-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
              if (r.code) await r.leave();
              const ok = await r.join(f.room!.code);
              setBusy(false);
              if (!ok) setMsg(t("That room is closed already."));
            }}
          >
            {t("Join")}
          </button>
        </div>
      ))}
    </div>
  );

  if (!r.code) {
    return (
      <section className="card mb-6 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <Users size={16} /> {t("Study room")}
        </h2>
        {inviteList}
        <p className="mb-4 text-sm text-muted">
          {t(
            "Study together: everyone in the room shares one timer (Pomodoro or a free timer that counts up) and sees who's there. Your study time is saved in your own stats.",
          )}
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 text-sm font-medium">{t("Start a room")}</div>
            <input
              className="input mb-2"
              placeholder={t("Name, e.g. Library crew")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <ModeSwitch mode={mode} onChange={setMode} className="mb-2" />
            {mode === "free" ? (
              <p className="mb-2 text-xs text-muted">
                {t("Counts up until someone presses Stop. Everyone's time is saved then.")}
              </p>
            ) : (
              <div className="mb-2 flex items-center gap-2 text-sm">
                <label className="flex items-center gap-1">
                  <input
                    type="number"
                    className="input w-16 py-1"
                    min={1}
                    max={180}
                    value={focus}
                    onChange={(e) => setFocus(Number(e.target.value) || 1)}
                  />
                  {t("min focus")}
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="number"
                    className="input w-16 py-1"
                    min={1}
                    max={60}
                    value={brk}
                    onChange={(e) => setBrk(Number(e.target.value) || 1)}
                  />
                  {t("min break")}
                </label>
              </div>
            )}
            <button
              className="btn btn-primary w-full justify-center"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMsg(null);
                try {
                  await r.create(name, Math.min(180, Math.max(1, focus)), Math.min(60, Math.max(1, brk)), mode);
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : t("Could not create the room."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("Start a room")}
            </button>
          </div>
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 text-sm font-medium">{t("Join a friend's room")}</div>
            <input
              className="input mb-2 font-mono uppercase"
              placeholder={t("Room code")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doJoin()}
            />
            <button className="btn w-full justify-center" disabled={!code.trim() || busy} onClick={doJoin}>
              {t("Join")}
            </button>
          </div>
        </div>
        {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
      </section>
    );
  }

  if (!r.room) {
    return (
      <section className="card mb-6 flex items-center gap-3 p-5 text-sm">
        <Users size={16} />
        <span className="flex-1 text-muted">{r.error ?? t("Joining the room…")}</span>
        <button className="btn" onClick={() => r.leave()}>
          <DoorOpen size={14} /> {t("Leave")}
        </button>
      </section>
    );
  }

  const room = r.room;
  const free = r.mode === "free";
  return (
    <section className="card mb-6 p-5" data-room>
      {inviteList}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users size={16} /> {room.name}
        </h2>
        {!free && (
          <span className="text-xs text-muted">
            {t("round {v}", { v: room.round + (room.phase === "focus" ? 1 : 0) })}
          </span>
        )}
        <ModeSwitch mode={r.mode} onChange={r.setMode} small />
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-muted">{t("Code")}</span>
          <code className="rounded bg-hover px-1.5 py-0.5 font-mono text-sm font-semibold tracking-wider">
            {r.code}
          </code>
          <button
            className="icon-btn"
            title={t("Copy the code")}
            onClick={() => {
              navigator.clipboard?.writeText(r.code!);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          {!free && (
            <Popover
              align="right"
              width={230}
              trigger={({ toggle }) => (
                <button className="icon-btn" title={t("Timer lengths")} onClick={toggle}>
                  <Settings2 size={14} />
                </button>
              )}
            >
              {() => (
                <div className="space-y-2 p-3 text-sm">
                  <label className="flex items-center justify-between gap-2">
                    {t("Focus (min)")}
                    <input
                      type="number"
                      className="input w-20 py-1"
                      min={1}
                      max={180}
                      defaultValue={room.focus}
                      onBlur={(e) => r.setLengths(Number(e.target.value) || room.focus, room.brk)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    {t("Break (min)")}
                    <input
                      type="number"
                      className="input w-20 py-1"
                      min={1}
                      max={60}
                      defaultValue={room.brk}
                      onBlur={(e) => r.setLengths(room.focus, Number(e.target.value) || room.brk)}
                    />
                  </label>
                  <p className="text-xs text-muted">{t("Changes apply to everyone in the room.")}</p>
                </div>
              )}
            </Popover>
          )}
          <button
            className="btn py-1 text-sm"
            onClick={() => r.leave()}
            title={t("Leave the room: your time so far is saved, and the timer keeps going for the others")}
          >
            <DoorOpen size={14} /> {t("Save & leave")}
          </button>
        </div>
      </div>

      {big && <RoomBigScreen onClose={() => setBig(false)} />}
      <div className="flex flex-wrap items-center gap-6">
        {free ? <RoomStopwatchRing /> : <RoomRing />}
        <div className="min-w-0 flex-1">
          <RoomStatus />
          <div className="mb-4 flex flex-wrap gap-2">
            <RoomButtons />
            <button
              className="btn"
              onClick={() => setBig(true)}
              title={t("Show the room timer big, on the whole screen")}
            >
              <Maximize2 size={14} /> {t("Focus mode")}
            </button>
          </div>
          <RoomTaskPicker />
          <HereNow />
        </div>
      </div>
      {friends.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
            <Send size={12} /> {t("Invite friends")}
          </div>
          {!sharing ? (
            <p className="text-xs text-muted">
              {t(
                'Turn on "Share my progress with friends" above to invite friends with one click. Or send them the code.',
              )}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {friends
                .filter((f) => !r.here.some((m) => m.uid === f.uid))
                .map((f) => {
                  const inv = profile?.room_invite?.code === r.code ? profile.room_invite : null;
                  const sent = !!inv?.to.includes(f.uid);
                  return (
                    <button
                      key={f.uid}
                      className={`flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs ${
                        sent ? "border-accent bg-hover" : "border-line hover:bg-hover"
                      }`}
                      title={sent ? t("Invited. Click to take the invite back") : t("Invite {name}", { name: f.name })}
                      onClick={() => {
                        const to = inv?.to ?? [];
                        setProfile({
                          room_invite: {
                            code: r.code!,
                            name: room.name,
                            to: sent ? to.filter((u) => u !== f.uid) : [...to, f.uid],
                          },
                        });
                      }}
                    >
                      <Face p={f} /> {f.name}
                      {sent ? (
                        <Check size={12} className="text-accent" />
                      ) : (
                        <span className="text-muted">{t("Invite")}</span>
                      )}
                    </button>
                  );
                })}
            </div>
          )}
          {sharing && (
            <p className="mt-2 text-xs text-muted">
              {t("They see the invite on their Friends page within a minute and can join with one click.")}
            </p>
          )}
        </div>
      )}
      {r.error && <p className="mt-3 text-sm text-muted">{r.error}</p>}
    </section>
  );
}

/** Pomodoro | Free timer switch for a study room. */
function ModeSwitch({
  mode,
  onChange,
  small = false,
  className = "",
}: {
  mode: "pomodoro" | "free";
  onChange: (m: "pomodoro" | "free") => void;
  small?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex rounded-lg bg-hover p-0.5 ${small ? "text-xs" : "text-sm"} ${className}`} role="tablist">
      {(
        [
          ["pomodoro", "Pomodoro"],
          ["free", t("Free timer")],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={mode === id}
          onClick={() => onChange(id)}
          className={`flex-1 rounded-md px-2.5 py-0.5 ${mode === id ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text"}`}
          title={id === "free" ? t("A shared stopwatch that counts up") : t("Focus and break blocks")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** "Focus" / "Break" / "Free timer" (and paused), with a line on what happens next. */
function RoomStatus({ center = false }: { center?: boolean }) {
  const r = useRoom();
  const room = r.room!;
  const free = r.mode === "free";
  return (
    <div className={center ? "text-center" : ""}>
      <div
        className="mb-1 h-5 text-sm leading-5 font-semibold uppercase tracking-wide"
        style={{
          color: free ? "var(--accent)" : room.phase === "focus" ? "var(--st-todo-fg)" : "var(--st-ready-fg)",
        }}
      >
        {free ? t("Free timer") : room.phase === "focus" ? t("Focus") : t("Break")}
        {!free && center && t(" · round {v}", { v: room.round + (room.phase === "focus" ? 1 : 0) })}
        {!r.running && (free ? (r.elapsed ? t(" · paused") : "") : t(" · paused"))}
        {/* Your own break, on the same line, so nothing below moves. */}
        {r.away && (
          <span
            className="room-break-tag ml-2 inline-flex items-center gap-1 align-top leading-5 normal-case tracking-normal"
            style={{ color: "var(--st-ready-fg)" }}
            title={t("You're on a break. Your time isn't counted until you're back.")}
          >
            <Coffee size={13} className="shrink-0" /> {t("You're on a break")}
          </span>
        )}
      </div>
      {free && r.running ? (
        <div className="mb-3" />
      ) : (
        <p className="mb-3 text-sm text-muted">
          {free
            ? r.elapsed
              ? t("Paused. Start again, or Stop to save the time.")
              : t("Press start when everyone is ready. It counts up until someone stops it.")
            : room.phase === "focus"
              ? r.running
                ? t("Heads down. The break starts by itself.")
                : t("Press start when everyone is ready.")
              : t("Stretch, drink some water. Focus waits for someone to press start.")}
        </p>
      )}
    </div>
  );
}

/** Start / Pause, and Skip (Pomodoro) or Stop & save (free timer). */
function RoomButtons({ big = false }: { big?: boolean }) {
  const r = useRoom();
  const { user } = useData();
  const room = r.room!;
  const free = r.mode === "free";
  const cls = big ? "flex-1 justify-center py-2.5 text-base" : "";
  const icon = big ? 17 : 14;
  return (
    <>
      {r.running ? (
        <button className={`btn ${cls}`} onClick={r.pause}>
          <Pause size={icon} /> {t("Pause")}
        </button>
      ) : (
        <button className={`btn btn-primary ${cls}`} onClick={r.start}>
          <Play size={icon} /> {t("Start")}
        </button>
      )}
      {free ? (
        <button
          className={`btn ${cls}`}
          onClick={async () => {
            // With others in the room, check first: it stops their timer too.
            const others = r.here.filter((m) => m.uid !== user?.uid).length;
            if (
              others &&
              !(await askConfirm(t("Stop the timer for everyone?"), {
                body: t(
                  "Everyone's time is saved and the room's timer goes back to 0:00 for all {n} people. Only leaving yourself? Press Save & leave instead: your time is saved and the timer keeps going for the others.",
                  { n: others + 1 },
                ),
                ok: t("Stop for everyone"),
              }))
            )
              return;
            r.stop();
          }}
          disabled={!r.elapsed}
          title={t(
            "Stops the timer for everyone in the room and saves everyone's time. Leaving on your own? Press Save & leave: your time is saved and the timer keeps going for the others.",
          )}
        >
          <Square size={icon - 1} /> {t("Stop & save for all")}
        </button>
      ) : (
        <button
          className={`btn ${cls}`}
          onClick={r.skip}
          title={room.phase === "focus" ? t("Go to the break") : t("Back to focus")}
        >
          <SkipForward size={icon} /> {t("Skip")}
        </button>
      )}
      {r.away ? (
        <button
          className={`btn btn-primary ${cls}`}
          onClick={() => r.setAway(false)}
          title={t("End your break: your time counts again")}
        >
          <Play size={icon} /> {t("I'm back")}
        </button>
      ) : (
        <button
          className={`btn ${cls}`}
          onClick={() => r.setAway(true)}
          title={t(
            "Only for you: the room's timer keeps going for everyone, but your time isn't counted until you're back",
          )}
        >
          <Coffee size={icon} /> {t("My break")}
        </button>
      )}
    </>
  );
}

function HereNow({ center = false }: { center?: boolean }) {
  const r = useRoom();
  return (
    <div className={`flex flex-wrap items-center gap-2 ${center ? "justify-center" : ""}`}>
      <span className="text-xs text-muted">{t("In the room ({length})", { length: r.here.length })}</span>
      {r.here.map((m) => (
        <RoomPerson key={m.uid} m={m} />
      ))}
    </div>
  );
}

/** Someone in the room. Click anyone but yourself to add them as a friend, without needing their code. */
function RoomPerson({ m }: { m: ReturnType<typeof useRoom>["here"][number] }) {
  const { user, profile, addFriend } = useData();
  const [state, setState] = useState<"idle" | "busy" | "added" | "notSharing" | "failed">("idle");
  const isFriend = !!profile?.friends?.includes(m.uid);
  const cls = `flex items-center gap-1.5 rounded-full bg-hover py-0.5 pr-2.5 pl-0.5 text-xs ${m.away || m.idle ? "text-muted" : ""}`;
  const title = m.away
    ? t("{name} is on a break", { name: m.name })
    : m.idle
      ? t("{name} is still in the room, but doesn't have it open right now", { name: m.name })
      : undefined;
  const chip = (
    <>
      <span className={m.away || m.idle ? "opacity-50" : ""}>
        <Face p={m} />
      </span>
      {m.name}
      {m.away ? (
        <span className="flex items-center gap-0.5">
          <Coffee size={11} /> {t("break")}
        </span>
      ) : (
        m.idle && (
          <span className="flex items-center gap-0.5">
            <EyeOff size={11} /> {t("not looking")}
          </span>
        )
      )}
    </>
  );

  if (m.uid === user?.uid)
    return (
      <span className={cls} title={title}>
        {chip}
      </span>
    );

  const add = async () => {
    // Offline, a lookup comes back empty, which would wrongly read as "not sharing".
    if (!navigator.onLine) return setState("failed");
    setState("busy");
    try {
      setState((await addFriend(m.uid)) ? "added" : "notSharing");
    } catch {
      setState("failed");
    }
  };

  return (
    <Popover
      width={240}
      trigger={({ toggle, open }) => (
        <button
          type="button"
          className={`${cls} cursor-pointer hover:brightness-95 ${open ? "ring-1 ring-accent" : ""}`}
          title={title}
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => {
            // Opening it again starts fresh, so an earlier "couldn't add" doesn't stick.
            if (!open && state !== "busy") setState("idle");
            toggle();
          }}
        >
          {chip}
        </button>
      )}
    >
      {() => (
        <>
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm font-medium">
            <Face p={m} /> <span className="min-w-0 truncate">{m.name}</span>
          </div>
          {isFriend ? (
            <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted">
              <UserCheck size={14} /> {t("You're friends")}
            </div>
          ) : (
            <MenuItem onClick={() => state !== "busy" && add()}>
              <UserPlus size={14} /> {state === "busy" ? t("Adding…") : t("Add friend")}
            </MenuItem>
          )}
          {(state === "added" || state === "notSharing" || state === "failed") && (
            <p className="px-2 pt-0.5 pb-1.5 text-xs text-muted" role="status">
              {state === "added"
                ? isSharing(profile)
                  ? t("You show up on their Friends tab too, the next time they open the app.")
                  : t("Turn on sharing on your Friends page so they can see you too.")
                : state === "notSharing"
                  ? t("{name} isn't sharing their progress. Ask them to turn on sharing on their Friends page first.", {
                      name: m.name,
                    })
                  : t("That didn't work. Check your connection and try again.")}
            </p>
          )}
        </>
      )}
    </Popover>
  );
}

/** The room timer on the whole screen, like focus mode for the normal timer. */
function RoomBigScreen({ onClose }: { onClose: () => void }) {
  const r = useRoom();
  const free = r.mode === "free";
  const fullscreenSupported = typeof document !== "undefined" && !!document.documentElement.requestFullscreen;
  const [size, setSize] = useState(300);

  // Esc leaves (a menu that's open closes first). The room ticks every second, which makes a new onClose each
  // time: read it from a ref, or the cleanup below would run every second and drop you out of full screen.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-modal-open],[data-popover-panel]")) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      // Leaving focus mode takes the browser out of full screen too.
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  // Bigger ring on bigger screens.
  useEffect(() => {
    const fit = () =>
      setSize(Math.round(Math.max(220, Math.min(440, window.innerWidth - 48, window.innerHeight * 0.45))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  if (!r.room) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-bg text-text"
      role="dialog"
      aria-label={t("Study room focus mode")}
    >
      <div className="absolute right-4 top-4 flex gap-1">
        {/* iPhones have no full screen for web pages */}
        {fullscreenSupported && (
          <button
            className="btn"
            title={t("Full screen")}
            onClick={() =>
              document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
            }
          >
            <Expand size={15} />
          </button>
        )}
        <button className="btn" onClick={onClose} title={t("Leave focus mode (Esc)")}>
          <X size={15} /> {t("Exit")}
        </button>
      </div>

      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-20">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Users size={18} /> {r.room.name}
        </div>
        {free ? <RoomStopwatchRing size={size} stroke={14} /> : <RoomRing size={size} stroke={14} />}
        <RoomStatus center />
        <div className="flex w-full max-w-sm gap-2">
          <RoomButtons big />
        </div>
        <div className="w-full">
          <RoomTaskPicker />
        </div>
        <HereNow center />
      </div>
    </div>,
    document.body,
  );
}
