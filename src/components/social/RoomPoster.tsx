"use client";

/**
 * The inside of a study room: a header with who's here (faces, top right) and Save & leave, a colored poster
 * with the room's ring and the controls, and a timeline of what you're on now and what you finished.
 */
import { useState } from "react";
import {
  Check,
  Clock,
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
  Target,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useRoom } from "./Room";
import { RoomTaskPicker, clock } from "./RoomTask";
import { Face, ModeSwitch } from "./StudyRoomCard";
import { Icon } from "../Icon";
import { Popover } from "../ui";
import { askConfirm } from "../Dialogs";
import { useData } from "@/lib/data";
import { tagFg } from "@/lib/constants";
import { formatMinutes } from "@/lib/stats";
import { isSharing } from "@/lib/types";
import type { PublicProfile } from "@/lib/backend";
import { dateLocale, t } from "@/lib/i18n";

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
        <div className="ml-auto flex items-center gap-3">
          <CodeButton />
          <People friends={friends} sharing={sharing} />
          <SaveAndLeave />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Poster onBig={onBig} />
        <Timeline />
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- header */

/** Everyone in the room as faces. Click them for the list (names, who's on a break, the code); + invites. */
function People({ friends, sharing }: { friends: PublicProfile[]; sharing: boolean }) {
  const r = useRoom();
  const shown = r.here.slice(0, 5);
  return (
    <div className="flex items-center">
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
      <InviteButton friends={friends} sharing={sharing} />
    </div>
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
      className="btn py-1.5 text-sm font-semibold"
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

/** The colored poster: the room's ring (or your break clock), and the controls. Its color follows the state. */
function Poster({ onBig }: { onBig: () => void }) {
  const r = useRoom();
  const free = r.mode === "free";
  const room = r.room!;
  const color = r.away ? "var(--st-ready)" : free || room.phase === "focus" ? "var(--accent)" : "var(--st-ready)";
  const hours = free ? Math.floor(r.elapsed / 3600) : 0;
  return (
    <div
      className="relative isolate flex flex-col overflow-hidden rounded-2xl p-5 text-white transition-colors duration-700"
      style={{ background: color }}
    >
      <div className="absolute -top-16 -right-16 -z-10 h-48 w-48 rounded-full bg-white/10" />
      <div className="absolute -bottom-20 -left-10 -z-10 h-56 w-56 rounded-full bg-black/10" />
      <div className="flex items-center justify-between text-sm font-semibold tracking-[0.2em] uppercase">
        <span className="opacity-85">
          {r.away
            ? t("Break")
            : free
              ? t("Free timer")
              : room.phase === "focus"
                ? t("Focus") + t(" · round {v}", { v: room.round + 1 })
                : t("Break")}
          {!r.running && !r.away && (free ? r.elapsed > 0 : true) && t(" · paused")}
        </span>
        {!r.away && hours > 0 && (
          <span className="flex gap-1" title={t("{n} full hours", { n: hours })}>
            {Array.from({ length: Math.min(hours, 8) }, (_, i) => (
              <span key={i} className="h-2.5 w-2.5 rounded-full bg-white" />
            ))}
          </span>
        )}
      </div>
      {/* The ring and the break clock sit on top of each other and hand over with a slide and fade. */}
      <div className="relative my-3 grid place-items-center">
        <div className={`poster-face col-start-1 row-start-1 ${r.away ? "" : "poster-face-on"}`}>
          <PosterRing />
        </div>
        <div
          className={`poster-face poster-face-break col-start-1 row-start-1 self-end justify-self-start ${
            r.away ? "poster-face-on" : ""
          }`}
          aria-hidden={!r.away}
        >
          <div className="leading-[0.85] font-black tracking-tighter tabular-nums">
            <Coffee size={52} className="poster-cup" />
            <div className="mt-2 text-6xl">{clock(r.awaySeconds)}</div>
          </div>
        </div>
      </div>
      <PosterButtons onBig={onBig} />
    </div>
  );
}

/** The room's time in a white ring: the free timer goes round once an hour; Pomodoro shows the phase. */
function PosterRing() {
  const r = useRoom();
  const free = r.mode === "free";
  const sec = free ? r.elapsed : r.left;
  const pct = free ? (r.elapsed % 3600) / 3600 : r.total ? 1 - r.left / r.total : 0;
  const size = 180;
  const stroke = 10;
  const c = size / 2;
  // Room for the glowing knob, so it never touches the edge.
  const R = c - stroke - 8;
  const C = 2 * Math.PI * R;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  // The dot at the end of the arc.
  const a = pct * 2 * Math.PI - Math.PI / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="max-w-full"
      role="img"
      aria-label={free ? t("{h} hours {m} minutes", { h, m }) : t("{mm}:{ss} left", { mm: m, ss: s })}
    >
      <circle cx={c} cy={c} r={R} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={R}
        fill="none"
        stroke="white"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
        transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: "stroke-dashoffset .9s linear" }}
      />
      {pct > 0.01 && (
        <circle
          cx={c + R * Math.cos(a)}
          cy={c + R * Math.sin(a)}
          r={stroke * 0.85}
          fill="white"
          style={{ filter: "drop-shadow(0 0 8px rgba(255,255,255,.8))", transition: "cx .9s linear, cy .9s linear" }}
        />
      )}
      <text
        x={c}
        y={c + (h ? 13 : 16)}
        textAnchor="middle"
        fill="white"
        fontWeight="900"
        fontSize={h ? 38 : 46}
        letterSpacing="-1.5"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {h
          ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
          : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`}
      </text>
    </svg>
  );
}

function PosterButtons({ onBig }: { onBig: () => void }) {
  const r = useRoom();
  const { user } = useData();
  const free = r.mode === "free";
  const soft =
    "flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition hover:bg-white/30 disabled:opacity-40";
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
    <div className="flex gap-2">
      <Tip label={r.running ? t("Pause") : t("Start")}>
        <button
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow transition active:scale-95"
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
          className={`${soft} ${r.away ? "bg-white! text-black" : ""}`}
          onClick={() => r.setAway(!r.away)}
          aria-label={r.away ? t("I'm back") : t("My break")}
        >
          <Coffee size={18} />
        </button>
      </Tip>
      {free ? (
        <Tip label={t("End for everyone")}>
          <button
            className={soft}
            onClick={stopAll}
            disabled={!r.elapsed}
            aria-label={t("End the session for everyone")}
          >
            <Square size={16} />
          </button>
        </Tip>
      ) : (
        <Tip label={room(r) === "focus" ? t("Skip to the break") : t("Back to focus")}>
          <button className={soft} onClick={r.skip} aria-label={t("Skip")}>
            <SkipForward size={18} />
          </button>
        </Tip>
      )}
      <Tip label={t("Focus mode")} className="ml-auto">
        <button className={soft} onClick={onBig} aria-label={t("Focus mode")}>
          <Maximize2 size={17} />
        </button>
      </Tip>
    </div>
  );
}
/** A label that rises above a control while you hover or focus it. `wide` wraps a longer explanation. */
function Tip({
  label,
  className = "",
  wide = false,
  align = "center",
  children,
}: {
  label: string;
  className?: string;
  wide?: boolean;
  align?: "center" | "right";
  children: React.ReactNode;
}) {
  const pos = align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span className={`group/tip relative inline-flex ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-20 mb-2 translate-y-1 scale-95 rounded-md bg-black/85 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 group-hover/tip:translate-y-0 group-hover/tip:scale-100 group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:scale-100 group-has-[:focus-visible]/tip:opacity-100 ${pos} ${
          wide ? "w-56 text-center leading-snug whitespace-normal" : "whitespace-nowrap"
        }`}
      >
        {label}
        <span
          className={`absolute top-full border-4 border-transparent border-t-black/85 ${
            align === "right" ? "right-3" : "left-1/2 -translate-x-1/2"
          }`}
        />
      </span>
    </span>
  );
}
const room = (r: ReturnType<typeof useRoom>) => r.room!.phase;

/* ---------------------------------------------------------------- timeline */

function useCourse() {
  const { courses } = useData();
  return (id: string | null | undefined) => courses.find((c) => c.id === id);
}

const hhmm = (at: number) => new Date(at).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });

/** What you're on now at the top, then what you finished here, newest first, on one line of dots. */
function Timeline() {
  const r = useRoom();
  const course = useCourse();
  const short = (d: { label: string; courseId?: string | null }) => {
    const c = course(d.courseId);
    return c && d.label.startsWith(`${c.name} · `) ? d.label.slice(c.name.length + 3) : d.label;
  };
  const cur = r.task ? course(r.task.courseId) : undefined;
  const total = r.done.reduce((a, d) => a + d.minutes, 0);
  const dot = (bg: string, children: React.ReactNode, cls = "") => (
    <span
      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-surface ${cls}`}
      style={{ background: bg }}
    >
      {children}
    </span>
  );
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">{t("This session")}</span>
        {r.done.length > 0 && (
          <span className="text-sm text-muted">
            <b className="text-base text-text tabular-nums">{formatMinutes(total)}</b> {t("done")}
          </span>
        )}
      </div>
      <ol className="relative">
        <span className="absolute top-3 bottom-3 left-[13px] w-0.5 rounded-full bg-line" aria-hidden />
        <li className="relative flex gap-3 pb-5">
          {r.task
            ? dot(cur ? tagFg(cur.color) : "var(--accent)", <Clock size={14} />, r.away ? "" : "room-dot-now")
            : dot("var(--hover)", <Target size={14} className="text-muted" />)}
          <div className="min-w-0 flex-1">
            <div className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
              {r.task ? (r.away ? t("Now · paused for your break") : t("Now")) : t("Up next")}
            </div>
            {r.task ? (
              <div key={r.task.itemId} className="room-now-card rounded-xl border border-line bg-surface p-3 shadow-sm">
                <div className="flex items-start gap-2">
                  {cur && <Icon value={cur.icon} size={18} className="mt-0.5" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs text-muted">{cur?.name}</div>
                    <div className="truncate font-semibold" title={r.task.label}>
                      {short(r.task)}
                    </div>
                  </div>
                  <span className={`font-mono text-xl font-bold tabular-nums ${r.away ? "text-muted" : ""}`}>
                    {clock(r.taskSeconds)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <Tip wide label={t("Done with it: ticks it off and saves the time it took. Then pick the next one.")}>
                    <button className="btn btn-primary py-1 text-sm" onClick={r.completeTask}>
                      <Check size={14} /> {t("Complete")}
                    </button>
                  </Tip>
                  <Tip
                    wide
                    className="min-w-0 flex-1"
                    label={t(
                      "Go on with something else. This one isn't ticked off: its time is saved and you can pick it again later.",
                    )}
                  >
                    <div className="w-full min-w-0">
                      <RoomTaskPicker plain pickOnly showDone={false} />
                    </div>
                  </Tip>
                  <Tip
                    wide
                    align="right"
                    label={t("Stop working on this for now. Nothing is deleted or ticked off: its time is saved.")}
                  >
                    <button
                      className="icon-btn"
                      onClick={() => r.setTask(null)}
                      aria-label={t("Stop working on this (time so far is saved)")}
                    >
                      <X size={14} />
                    </button>
                  </Tip>
                </div>
              </div>
            ) : (
              <RoomTaskPicker plain showDone={false} />
            )}
          </div>
        </li>
        {r.done.map((d, i) => {
          const c = course(d.courseId);
          return (
            <li key={d.at + ":" + i} className="room-done-item group relative flex items-center gap-3 pb-3 last:pb-0">
              {dot(c ? tagFg(c.color) : "var(--st-ready)", <Check size={14} strokeWidth={3} />)}
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                {c && <Icon value={c.icon} size={14} />}
                <span className="min-w-0 flex-1 truncate font-medium" title={d.label}>
                  {short(d)}
                </span>
                {/* Undo and Continue show on hover, where the times are. */}
                <span className="hidden shrink-0 gap-1 group-hover:flex">
                  {d.task && (
                    <button
                      className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
                      onClick={() => r.continueDone(d.at)}
                      title={t("Work on it some more: it stays done, and the time adds to what it took so far")}
                    >
                      {t("Continue")}
                    </button>
                  )}
                  <button
                    className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
                    onClick={() => r.undoDone(d.at)}
                    title={t("Not done after all: put its status back and work on it again. The time stays saved.")}
                  >
                    {t("Undo")}
                  </button>
                </span>
                <span className="shrink-0 text-xs text-muted tabular-nums group-hover:hidden">{hhmm(d.at)}</span>
                <span className="w-14 shrink-0 rounded-md bg-hover py-0.5 text-center text-xs font-semibold tabular-nums">
                  {d.minutes ? formatMinutes(d.minutes) : t("< 1 min")}
                </span>
              </div>
            </li>
          );
        })}
        {r.done.length === 0 && (
          <li className="pl-10 text-sm text-muted">{t("What you complete here lines up below.")}</li>
        )}
      </ol>
    </div>
  );
}
