"use client";

/** The gear in a study room: how it looks for you, and the room's timer lengths. */
import { Settings } from "lucide-react";
import { useRoom } from "./Room";
import { Popover } from "../ui";
import { useData } from "@/lib/data";
import type { RoomLook } from "@/lib/types";
import { t } from "@/lib/i18n";

export function useRoomLook() {
  const { profile, setProfile } = useData();
  const look: Required<RoomLook> = { design: "new", block: true, timeline: "small", ...profile?.room_look };
  const set = (patch: RoomLook) => setProfile({ room_look: { ...profile?.room_look, ...patch } });
  return [look, set] as const;
}

/** `focus`: in focus mode only the timeline can change (the rest is about the card on the Friends tab). */
export function RoomSettingsButton({ focus = false }: { focus?: boolean }) {
  const [look, set] = useRoomLook();
  const label = focus ? t("Focus mode settings") : t("Room settings");
  return (
    <Popover
      align={focus ? "right" : "left"}
      width={270}
      trigger={({ toggle, open }) => (
        <button
          className={focus ? "btn" : `icon-btn ${open ? "bg-hover text-text" : ""}`}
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
