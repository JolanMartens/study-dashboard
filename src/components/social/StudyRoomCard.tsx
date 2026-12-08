"use client";

import { useState } from "react";
import { Check, Copy, DoorOpen, Pause, Play, Settings2, SkipForward, Users } from "lucide-react";
import { RoomRing, useRoom } from "./Room";
import { Popover } from "../ui";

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

/** Start, join and run a study room (shared focus timer) on the Social tab. */
export function StudyRoomCard() {
  const r = useRoom();
  const [name, setName] = useState("");
  const [focus, setFocus] = useState(50);
  const [brk, setBrk] = useState(10);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const doJoin = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setMsg(null);
    const ok = await r.join(code);
    setBusy(false);
    if (!ok) setMsg("No room with that code. Check it, or ask your friend for a new one.");
    else setCode("");
  };

  if (!r.code) {
    return (
      <section className="card mb-6 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <Users size={16} /> Study room
        </h2>
        <p className="mb-4 text-sm text-muted">
          Study together: everyone in the room shares one focus timer and sees who&apos;s there. Your focus time is
          saved in your own stats.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 text-sm font-medium">Start a room</div>
            <input
              className="input mb-2"
              placeholder="Name, e.g. Library crew"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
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
                min focus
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
                min break
              </label>
            </div>
            <button
              className="btn btn-primary w-full justify-center"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMsg(null);
                try {
                  await r.create(name, Math.min(180, Math.max(1, focus)), Math.min(60, Math.max(1, brk)));
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : "Could not create the room.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Start a room
            </button>
          </div>
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 text-sm font-medium">Join a friend&apos;s room</div>
            <input
              className="input mb-2 font-mono uppercase"
              placeholder="Room code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doJoin()}
            />
            <button className="btn w-full justify-center" disabled={!code.trim() || busy} onClick={doJoin}>
              Join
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
        <span className="flex-1 text-muted">{r.error ?? "Joining the room…"}</span>
        <button className="btn" onClick={() => r.leave()}>
          <DoorOpen size={14} /> Leave
        </button>
      </section>
    );
  }

  const room = r.room;
  return (
    <section className="card mb-6 p-5" data-room>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users size={16} /> {room.name}
        </h2>
        <span className="text-xs text-muted">round {room.round + (room.phase === "focus" ? 1 : 0)}</span>
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-muted">Code</span>
          <code className="rounded bg-hover px-1.5 py-0.5 font-mono text-sm font-semibold tracking-wider">
            {r.code}
          </code>
          <button
            className="icon-btn"
            title="Copy the code"
            onClick={() => {
              navigator.clipboard?.writeText(r.code!);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <Popover
            align="right"
            width={230}
            trigger={({ toggle }) => (
              <button className="icon-btn" title="Timer lengths" onClick={toggle}>
                <Settings2 size={14} />
              </button>
            )}
          >
            {() => (
              <div className="space-y-2 p-3 text-sm">
                <label className="flex items-center justify-between gap-2">
                  Focus (min)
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
                  Break (min)
                  <input
                    type="number"
                    className="input w-20 py-1"
                    min={1}
                    max={60}
                    defaultValue={room.brk}
                    onBlur={(e) => r.setLengths(room.focus, Number(e.target.value) || room.brk)}
                  />
                </label>
                <p className="text-xs text-muted">Changes apply to everyone in the room.</p>
              </div>
            )}
          </Popover>
          <button className="btn py-1 text-sm" onClick={() => r.leave()}>
            <DoorOpen size={14} /> Leave
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <RoomRing />
        <div className="min-w-0 flex-1">
          <div
            className="mb-1 text-sm font-semibold uppercase tracking-wide"
            style={{ color: room.phase === "focus" ? "var(--st-todo-fg)" : "var(--st-ready-fg)" }}
          >
            {room.phase === "focus" ? "Focus" : "Break"}
            {!r.running && " · paused"}
          </div>
          <p className="mb-3 text-sm text-muted">
            {room.phase === "focus"
              ? r.running
                ? "Heads down. The break starts by itself."
                : "Press start when everyone is ready."
              : "Stretch, drink some water. Focus waits for someone to press start."}
          </p>
          <div className="mb-4 flex gap-2">
            {r.running ? (
              <button className="btn" onClick={r.pause}>
                <Pause size={14} /> Pause
              </button>
            ) : (
              <button className="btn btn-primary" onClick={r.start}>
                <Play size={14} /> Start
              </button>
            )}
            <button
              className="btn"
              onClick={r.skip}
              title={room.phase === "focus" ? "Go to the break" : "Back to focus"}
            >
              <SkipForward size={14} /> Skip
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Here now ({r.here.length})</span>
            {r.here.map((m) => (
              <span
                key={m.uid}
                className="flex items-center gap-1.5 rounded-full bg-hover py-0.5 pr-2.5 pl-0.5 text-xs"
              >
                <Face p={m} /> {m.name}
              </span>
            ))}
          </div>
        </div>
      </div>
      {r.error && <p className="mt-3 text-sm text-muted">{r.error}</p>}
    </section>
  );
}
