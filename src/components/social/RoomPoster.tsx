"use client";

/**
 * The inside of a study room: a header with who's here (faces, top right) and Save & leave, the poster
 * with the room's ring and the controls, and a timeline of what you're on now and what you finished.
 */
import { useState } from "react";
import {
  Check,
  Coffee,
  Copy,
  DoorOpen,
  EyeOff,
  Maximize2,
  Pause,
  Play,
  Plus,
  Search,
  Settings2,
  SkipForward,
  Square,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useRoom } from "./Room";
import { POSTER_BTN, POSTER_BTN_MAIN, POSTER_BTN_ON, Poster, Tip } from "../focus/Poster";
import { Timeline } from "../focus/Timeline";
import { Face, ModeSwitch } from "./StudyRoomCard";
import { Popover } from "../ui";
import { askConfirm } from "../Dialogs";
import { useData } from "@/lib/data";
import { isSharing } from "@/lib/types";
import type { PublicProfile } from "@/lib/backend";
import { t } from "@/lib/i18n";

type Member = ReturnType<typeof useRoom>["here"][number];

export function RoomPoster({
  friends,
  sharing,
  onBig,
}: {
  friends: PublicProfile[];
  sharing: boolean;
  onBig: () => void;
}) {
  const r = useRoom();
  const free = r.mode === "free";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="flex min-w-0 items-center gap-2 font-semibold">
          <Users size={16} className="shrink-0" /> <span className="truncate">{r.room!.name}</span>
        </h2>
        <ModeSwitch mode={r.mode} onChange={r.setMode} small />
        {!free && <LengthsButton />}
        <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto">
          <CodeButton />
          <People friends={friends} sharing={sharing} />
          <SaveAndLeave />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Poster>
          <RoomButtons onBig={onBig} />
        </Poster>
        <Timeline />
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- header */

/** Who's in the room, and + to invite. */
function People({ friends, sharing }: { friends: PublicProfile[]; sharing: boolean }) {
  return (
    <div className="flex items-center max-sm:ml-auto">
      <RoomFaces />
      <InviteButton friends={friends} sharing={sharing} />
    </div>
  );
}

/** Everyone in the room as faces. Click them for the list (names, who's on a break, the code). */
export function RoomFaces() {
  const r = useRoom();
  const shown = r.here.slice(0, 5);
  return (
    <Popover
      align="right"
      width={300}
      trigger={({ toggle, open }) => (
        <button
          className={`flex items-center rounded-full p-0.5 transition ${open ? "bg-hover" : "hover:bg-hover"}`}
          onClick={toggle}
          aria-expanded={open}
          title={t("In the room ({length})", { length: r.here.length })}
        >
          <span className="flex -space-x-1.5">
            {shown.map((m) => (
              <span key={m.uid} className="relative flex rounded-full bg-surface ring-2 ring-surface">
                <Face p={m} />
                <StatusDot m={m} />
              </span>
            ))}
            {r.here.length > shown.length && (
              <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-hover text-[11px] font-semibold ring-2 ring-surface">
                +{r.here.length - shown.length}
              </span>
            )}
          </span>
        </button>
      )}
    >
      {() => <PeopleList />}
    </Popover>
  );
}

function StatusDot({ m }: { m: Member }) {
  return (
    <span
      className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface"
      style={{ background: m.away ? "var(--st-mastered)" : m.idle ? "var(--muted)" : "var(--st-ready)" }}
    />
  );
}

/** The room code, clearly a button: click to copy it. */
function CodeButton() {
  const r = useRoom();
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="group flex items-center gap-2 rounded-lg border border-line bg-surface py-1 pr-2 pl-2.5 text-sm transition hover:border-accent hover:bg-hover"
      title={t("Copy the code")}
      onClick={() => {
        navigator.clipboard?.writeText(r.code!);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      <span className="text-xs text-muted">{t("Code")}</span>
      <code className="font-mono font-semibold tracking-wider">{r.code}</code>
      <span
        className={`flex h-6 items-center gap-1 rounded-md px-1.5 text-xs font-medium transition ${
          copied ? "bg-accent text-accent-fg" : "bg-hover text-muted group-hover:text-text"
        }`}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? t("Copied") : t("Copy")}
      </span>
    </button>
  );
}

/** The popup behind the faces: everyone with their full name and what they're doing, and the room code. */
function PeopleList() {
  const r = useRoom();
  const [copied, setCopied] = useState(false);
  return (
    <div className="p-1.5">
      <div className="mb-1 px-1 text-xs font-medium text-muted">
        {t("In the room ({length})", { length: r.here.length })}
      </div>
      <div className="flex flex-col">
        {r.here.map((m) => (
          <PersonRow key={m.uid} m={m} />
        ))}
      </div>
      <button
        className="mt-2 flex w-full items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-sm hover:bg-hover"
        title={t("Copy the code")}
        onClick={() => {
          navigator.clipboard?.writeText(r.code!);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        <span className="text-xs text-muted">{t("Code")}</span>
        <code className="flex-1 text-center font-mono font-semibold tracking-wider">{r.code}</code>
        {copied ? <Check size={14} /> : <Copy size={14} className="text-muted" />}
      </button>
    </div>
  );
}

/** One person in the list. Someone who isn't your friend yet gets an Add button (no code needed). */
function PersonRow({ m }: { m: Member }) {
  const { user, profile, addFriend } = useData();
  const [state, setState] = useState<"idle" | "busy" | "added" | "notSharing" | "failed">("idle");
  const me = m.uid === user?.uid;
  const isFriend = !!profile?.friends?.includes(m.uid);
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
    <div className="rounded-md px-1 py-1">
      <div className="flex items-center gap-2 text-sm">
        <span className="relative flex shrink-0">
          <Face p={m} />
          <StatusDot m={m} />
        </span>
        <span className="min-w-0 flex-1 truncate">
          {m.name}
          {me && <span className="text-muted"> ({t("you")})</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
          {m.away ? (
            <>
              <Coffee size={11} /> {t("break")}
            </>
          ) : m.idle ? (
            <>
              <EyeOff size={11} /> {t("not looking")}
            </>
          ) : (
            t("studying")
          )}
        </span>
        {!me &&
          (isFriend || state === "added" ? (
            <span title={t("You're friends")}>
              <UserCheck size={14} className="text-muted" />
            </span>
          ) : (
            <button
              className="icon-btn h-6 w-6"
              onClick={() => state !== "busy" && add()}
              title={state === "busy" ? t("Adding…") : t("Add friend")}
            >
              <UserPlus size={13} />
            </button>
          ))}
      </div>
      {(state === "added" || state === "notSharing" || state === "failed") && (
        <p className="mt-0.5 pl-9 text-xs text-muted" role="status">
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
    </div>
  );
}

/** The + after the faces: invite friends from a searchable list, or copy the code. */
function InviteButton({ friends, sharing }: { friends: PublicProfile[]; sharing: boolean }) {
  const r = useRoom();
  const { profile, setProfile } = useData();
  const [q, setQ] = useState("");
  const inv = profile?.room_invite?.code === r.code ? profile!.room_invite! : null;
  const list = friends.filter((f) => !r.here.some((m) => m.uid === f.uid));
  const shown = list.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Popover
      align="right"
      width={290}
      className="-ml-1.5"
      trigger={({ toggle, open }) => (
        <button
          className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-dashed transition ${
            open
              ? "border-accent bg-accent text-accent-fg"
              : "border-line bg-surface text-muted hover:border-accent hover:text-accent"
          }`}
          onClick={() => {
            setQ("");
            toggle();
          }}
          title={t("Invite friends")}
          aria-label={t("Invite friends")}
        >
          <Plus size={15} strokeWidth={2.5} />
        </button>
      )}
    >
      {() => (
        <div className="p-1.5 text-sm">
          <div className="mb-1 px-1 text-xs font-medium text-muted">{t("Invite friends")}</div>
          {!sharing ? (
            <p className="p-1 text-xs text-muted">
              {t(
                'Turn on "Share my progress with friends" above to invite friends with one click. Or send them the code.',
              )}
            </p>
          ) : list.length === 0 ? (
            <p className="p-1 text-xs text-muted">
              {t("All your friends are here already. Or send someone the code.")}
            </p>
          ) : (
            <>
              {list.length > 6 && (
                <div className="relative mb-1.5">
                  <Search size={13} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
                  <input
                    className="input py-1 pl-7 text-sm"
                    placeholder={t("Search friends")}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    autoFocus
                  />
                </div>
              )}
              <div className="max-h-64 overflow-y-auto">
                {shown.map((f) => {
                  const sent = !!inv?.to.includes(f.uid);
                  return (
                    <button
                      key={f.uid}
                      className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-hover"
                      onClick={() => {
                        const to = inv?.to ?? [];
                        setProfile({
                          room_invite: {
                            code: r.code!,
                            name: r.room!.name,
                            to: sent ? to.filter((u) => u !== f.uid) : [...to, f.uid],
                          },
                        });
                      }}
                    >
                      <Face p={f} />
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      {sent ? (
                        <span className="flex items-center gap-1 text-xs text-accent">
                          <Check size={13} /> {t("Invited")}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">{t("Invite")}</span>
                      )}
                    </button>
                  );
                })}
                {shown.length === 0 && <p className="p-1.5 text-xs text-muted">{t("No friend with that name.")}</p>}
              </div>
            </>
          )}
          <p className="mt-1.5 border-t border-line px-1 pt-1.5 text-xs text-muted">
            {sharing && list.length > 0
              ? t("They see the invite on their Friends page within a minute and can join with one click.")
              : t("Room code: {code}", { code: r.code! })}
          </p>
        </div>
      )}
    </Popover>
  );
}

/** Leave on your own: your time is saved, the room keeps going for the others. */
function SaveAndLeave() {
  const r = useRoom();
  return (
    <button
      className="btn py-1.5 text-sm font-semibold whitespace-nowrap max-sm:w-full max-sm:justify-center"
      style={{
        background: "color-mix(in srgb, var(--danger) 12%, var(--surface))",
        borderColor: "color-mix(in srgb, var(--danger) 35%, var(--surface))",
        color: "var(--danger)",
      }}
      onClick={() => r.leave()}
      title={t("Leave the room: your time so far is saved, and the timer keeps going for the others")}
    >
      <DoorOpen size={15} /> {t("Save & leave")}
    </button>
  );
}

/** Focus and break lengths (Pomodoro). */
function LengthsButton() {
  const r = useRoom();
  const room = r.room!;
  return (
    <Popover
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
  );
}

/* ---------------------------------------------------------------- poster */

/** The room's controls: they work for everyone in it (except your own break). */
export function RoomButtons({ onBig }: { onBig?: () => void }) {
  const r = useRoom();
  const { user } = useData();
  const free = r.mode === "free";
  const stopAll = async () => {
    const others = r.here.filter((m) => m.uid !== user?.uid).length;
    const ok = await askConfirm(t("End the session for everyone?"), {
      body: others
        ? t(
            "This stops the room's timer for all {n} people and saves everyone's time. Only want to stop for yourself? Press Save & leave instead: your time is saved and the timer keeps going for the others.",
            { n: others + 1 },
          )
        : t("This stops the room's timer and saves your time. Want to keep the room open? Press Save & leave instead."),
      ok: t("End for everyone"),
      danger: true,
    });
    if (ok) r.stop();
  };
  return (
    <div className={`flex justify-center ${onBig ? "gap-2" : "gap-3"}`}>
      <Tip label={r.running ? t("Pause") : t("Start")}>
        <button
          className={POSTER_BTN_MAIN}
          onClick={r.running ? r.pause : r.start}
          aria-label={r.running ? t("Pause") : t("Start")}
        >
          {r.running ? (
            <Pause size={20} fill="currentColor" />
          ) : (
            <Play size={20} fill="currentColor" className="ml-0.5" />
          )}
        </button>
      </Tip>
      <Tip label={r.away ? t("I'm back") : t("My break")}>
        <button
          className={`${POSTER_BTN} ${r.away ? POSTER_BTN_ON : ""}`}
          onClick={() => r.setAway(!r.away)}
          aria-label={r.away ? t("I'm back") : t("My break")}
        >
          <Coffee size={18} />
        </button>
      </Tip>
      {free ? (
        <Tip label={t("End for everyone")}>
          <button
            className={POSTER_BTN}
            onClick={stopAll}
            disabled={!r.elapsed}
            aria-label={t("End the session for everyone")}
          >
            <Square size={16} />
          </button>
        </Tip>
      ) : (
        <Tip label={r.room!.phase === "focus" ? t("Skip to the break") : t("Back to focus")}>
          <button className={POSTER_BTN} onClick={r.skip} aria-label={t("Skip")}>
            <SkipForward size={18} />
          </button>
        </Tip>
      )}
      {onBig && (
        <Tip label={t("Focus mode")}>
          <button className={POSTER_BTN} onClick={onBig} aria-label={t("Focus mode")}>
            <Maximize2 size={17} />
          </button>
        </Tip>
      )}
    </div>
  );
}
