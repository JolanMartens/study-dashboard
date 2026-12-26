"use client";

import { useState } from "react";
import { ChevronRight, DoorOpen, Users } from "lucide-react";
import { useRoom } from "./Room";
import { PosterHeader, RoomPoster } from "./RoomPoster";
import { ClassicHeader, RoomClassic } from "./RoomClassic";
import { NewLookNote, PublicSwitch, RoomMode, RoomPrivacy, RoomSettingsButton, useRoomLook } from "./RoomLook";
import { useTimer } from "../focus/TimerProvider";
import { useData } from "@/lib/data";
import type { PublicProfile } from "@/lib/backend";
import { useIsPhone } from "@/lib/useIsPhone";
import { Modal } from "../ui";
import { t } from "@/lib/i18n";

export function Face({ p }: { p: { name: string; photoURL: string | null } }) {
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
  const { user } = useData();
  // Friends who invited you to a room they're in right now.
  const invites = friends.filter((f) => f.room && user && f.room.to.includes(user.uid) && f.room.code !== r.code);
  const [name, setName] = useState("");
  const [focus, setFocus] = useState(50);
  const [brk, setBrk] = useState(10);
  const [mode, setMode] = useState<"pomodoro" | "free">("pomodoro");
  const [isPublic, setIsPublic] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const isPhone = useIsPhone();
  const { setFocusMode } = useTimer();
  const [look] = useRoomLook();
  const classic = look.design === "classic";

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
            {r.code && <span className="block text-xs text-muted">{t("Leave your room first")}</span>}
          </span>
          <button
            className="btn btn-primary py-1 text-sm disabled:opacity-50"
            disabled={busy || !!r.code}
            title={r.code ? t("Leave your room first") : undefined}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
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
    const form = (
      <>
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
            <ModeSwitch mode={mode} onChange={setMode} className="mb-1" />
            <p className="mb-2 text-xs text-muted">{t("Pick now: it can't change once the room is made.")}</p>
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
            <div className="mb-3 flex items-center gap-2 text-xs text-muted">
              <PublicSwitch on={isPublic} onChange={setIsPublic} />
              <span className="min-w-0">
                {!isPublic
                  ? t("Friends need the code or an invite.")
                  : sharing
                    ? t("Friends can join from Studying right now.")
                    : t("Friends only see it when you share your progress (under Add friend).")}
              </span>
            </div>
            <button
              className="btn btn-primary w-full justify-center"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMsg(null);
                try {
                  await r.create(
                    name,
                    Math.min(180, Math.max(1, focus)),
                    Math.min(60, Math.max(1, brk)),
                    mode,
                    isPublic,
                  );
                  setIsPublic(false);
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
      </>
    );
    // On phones the room is one row you tap, and starting or joining one happens in a sheet.
    if (isPhone)
      return (
        <section className="card mb-4 p-4">
          {inviteList}
          <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(true)}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-fg">
              <Users size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="app-title block font-semibold">{t("Study together")}</span>
              <span className="block truncate text-xs text-muted">{t("Start a room or join one with a code")}</span>
            </span>
            <ChevronRight size={17} className="shrink-0 text-muted opacity-60" />
          </button>
          {msg && !open && <p className="mt-2 text-sm text-muted">{msg}</p>}
          {open && (
            <Modal title={t("Study room")} onClose={() => setOpen(false)}>
              {form}
            </Modal>
          )}
        </section>
      );
    return (
      <section className="card mb-6 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <Users size={16} /> {t("Study room")}
        </h2>
        {inviteList}
        {form}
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

  return (
    <>
      <NewLookNote />
      <section className="card mb-6 p-5" data-room>
        {inviteList}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="flex min-w-0 items-center gap-2 font-semibold">
            <Users size={16} className="shrink-0" /> <span className="truncate">{r.room.name}</span>
          </h2>
          {/* Together, so on a phone they move under the name as one line. */}
          <div className="flex shrink-0 items-center gap-2">
            <RoomPrivacy />
            <RoomMode />
            <RoomSettingsButton />
          </div>
          {classic ? <ClassicHeader /> : <PosterHeader friends={friends} sharing={sharing} />}
        </div>
        {classic ? (
          <RoomClassic friends={friends} sharing={sharing} onBig={() => setFocusMode(true)} />
        ) : (
          <RoomPoster onBig={() => setFocusMode(true)} />
        )}
        {r.error && <p className="mt-3 text-sm text-muted">{r.error}</p>}
      </section>
    </>
  );
}

/** Pomodoro | Free timer, for a new study room. */
function ModeSwitch({
  mode,
  onChange,
  className = "",
}: {
  mode: "pomodoro" | "free";
  onChange: (m: "pomodoro" | "free") => void;
  className?: string;
}) {
  return (
    <div className={`flex rounded-lg bg-hover p-0.5 text-sm ${className}`} role="tablist">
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
