"use client";

/** The gear in a study room: how it looks for you, and the room's timer lengths. */
import { Settings, Sparkles } from "lucide-react";
import { useRoom } from "./Room";
import { Popover } from "../ui";
import { useData } from "@/lib/data";
import type { RoomLook } from "@/lib/types";
import { t } from "@/lib/i18n";

export function useRoomLook() {
  const { profile, setProfile } = useData();
  const look: Required<RoomLook> = { design: "new", block: false, timeline: "small", ...profile?.room_look };
  const set = (patch: RoomLook) => setProfile({ room_look: { ...profile?.room_look, ...patch } });
  return [look, set] as const;
}

/** `focus`: in focus mode only the timeline can change (the rest is about the card on the Friends tab). */
export function RoomSettingsButton({ focus = false }: { focus?: boolean }) {
  const [look, set] = useRoomLook();
  const { profile } = useData();
  // Marked as long as the note about the new design is there.
  const mark = !focus && !profile?.room_look_seen;
  const label = focus ? t("Focus mode settings") : t("Room settings");
  return (
    <Popover
      align={focus ? "right" : "left"}
      width={270}
      trigger={({ toggle, open }) => (
        <button
          className={focus ? "btn h-9" : `icon-btn ${open ? "bg-hover text-text" : ""} ${mark ? "room-gear-new" : ""}`}
          title={label}
          aria-label={label}
          aria-expanded={open}
          onClick={toggle}
        >
          <Settings size={15} />
        </button>
      )}
    >
      {() => (
        <div className="flex flex-col gap-3 p-3 text-sm">
          {!focus && (
            <>
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{t("Look")}</span>
                <span className="text-xs text-muted">{t("Only for you")}</span>
              </div>
              <Choice
                label={t("Design")}
                value={look.design}
                options={[
                  ["new", t("New")],
                  ["classic", t("Classic")],
                ]}
                onChange={(design) => set({ design })}
              />
              {look.design === "new" && (
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  {t("Color behind the timer")}
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--accent)]"
                    checked={look.block}
                    onChange={(e) => set({ block: e.target.checked })}
                  />
                </label>
              )}
            </>
          )}
          {(focus || look.design === "new") && (
            <Choice
              label={t("Timeline")}
              value={look.timeline}
              options={[
                ["small", t("Small")],
                ["large", t("Large")],
              ]}
              onChange={(timeline) => set({ timeline })}
            />
          )}
          {!focus && <Lengths />}
        </div>
      )}
    </Popover>
  );
}

/** Above the study room, once: there's a new design, and where to change it back. */
export function NewLookNote() {
  const { profile, setProfile } = useData();
  const [look, set] = useRoomLook();
  if (!profile || profile.room_look_seen) return null;
  const classic = look.design === "classic";
  return (
    <div
      className="room-note relative mb-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border p-4 text-sm"
      role="status"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
        <Sparkles size={17} />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <div className="font-semibold">{t("The study room has a new design")}</div>
        <p className="text-muted">
          {t("Like the old one better? Switch back any time with the settings icon next to the room's name:")}{" "}
          <Settings size={14} className="inline align-[-2px] text-accent" />
        </p>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <button
          className="btn text-sm max-sm:flex-1 max-sm:justify-center"
          onClick={() => set({ design: classic ? "new" : "classic" })}
        >
          {classic ? t("Back to the new design") : t("Use the old design")}
        </button>
        <button
          className="btn btn-primary text-sm max-sm:flex-1 max-sm:justify-center"
          onClick={() => setProfile({ room_look_seen: true })}
        >
          {t("Got it")}
        </button>
      </div>
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <div className="flex rounded-lg bg-hover p-0.5 text-xs" role="radiogroup" aria-label={label}>
        {options.map(([id, name]) => (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={`rounded-md px-2.5 py-1 ${value === id ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text"}`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Focus and break lengths (Pomodoro), for everyone in the room. */
function Lengths() {
  const r = useRoom();
  const room = r.room;
  if (!room || r.mode === "free") return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">{t("Timer lengths")}</span>
        <span className="text-xs text-muted">{t("For everyone")}</span>
      </div>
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
    </div>
  );
}

/** A tiny switch with its state in words, as high as the timer label next to it. */
export function PublicSwitch({
  on,
  onChange,
  disabled = false,
  title,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={t("Public room")}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex shrink-0 items-center gap-1.5 rounded-md bg-hover px-2 py-0.5 text-xs font-medium text-muted enabled:hover:text-text disabled:cursor-default"
    >
      <span
        className={`relative h-3 w-5 rounded-full transition-colors ${disabled ? "opacity-60" : ""}`}
        style={{ background: on ? "var(--accent)" : "color-mix(in srgb, var(--muted) 45%, transparent)" }}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-2 w-2 rounded-full bg-surface transition-transform ${on ? "translate-x-2" : ""}`}
        />
      </span>
      {on ? t("Public") : t("Private")}
    </button>
  );
}

/** Private or public, in the room itself. Everyone sees it; only the person who made the room can switch it. */
export function RoomPrivacy() {
  const r = useRoom();
  const what = r.isPublic
    ? t("Public: friends can join from Studying right now")
    : t("Private: friends need the code or an invite");
  return (
    <PublicSwitch
      on={r.isPublic}
      onChange={r.setPublic}
      disabled={!r.canSetPublic}
      title={r.canSetPublic ? what : `${what}. ${t("Only the person who made the room can change this.")}`}
    />
  );
}

/** What the room's timer is: picked when the room was made, so it's only shown. */
export function RoomMode() {
  const r = useRoom();
  return (
    <span
      className="shrink-0 rounded-md bg-hover px-2 py-0.5 text-xs font-medium text-muted"
      title={t("Picked when the room was made")}
    >
      {r.mode === "free" ? t("Free timer") : `Pomodoro ${r.room!.focus}/${r.room!.brk}`}
    </span>
  );
}
