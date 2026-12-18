"use client";

import { Check, Plus, X } from "lucide-react";
import { SLOT_PRESETS } from "@/lib/plan";
import { SettingTitle } from "@/components/ui";
import { t } from "@/lib/i18n";

/** Pick how a day is split in a planner: one of the presets, or your own names (up to 4). */
export function SlotEditor({ slots, onChange }: { slots: string[]; onChange: (next: string[]) => void }) {
  return (
    <div>
      <SettingTitle help={t("The rows of your planner. Each part of the day gets its own row in every day.")}>
        {t("Split each day into")}
      </SettingTitle>
      <div className="mb-3 flex flex-col gap-1">
        {SLOT_PRESETS.map((p) => {
          const active = p.slots.join() === slots.join();
          return (
            <button
              key={p.label}
              onClick={() => onChange(p.slots)}
              className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-sm ${active ? "border-accent bg-hover" : "border-line"}`}
            >
              {p.label}
              {active && <Check size={14} />}
            </button>
          );
        })}
      </div>
      <SettingTitle
        help={t("Rename the parts, or add your own (up to 4).")}
        more={t("Removing a part moves its blocks to the last part, so nothing gets lost.")}
      >
        {t("Or name them yourself")}
      </SettingTitle>
      <div className="flex flex-col gap-1">
        {slots.map((s, i) => (
          <div key={`${i}-${s}`} className="flex gap-1">
            <input
              className="input py-1 text-sm"
              defaultValue={s}
              onBlur={(e) => {
                const v = e.target.value.trim() || s;
                if (v !== s) onChange(slots.map((x, j) => (j === i ? v : x)));
              }}
            />
            {slots.length > 1 && (
              <button
                className="icon-btn"
                title={t("Remove (its blocks move to the last part)")}
                onClick={() => onChange(slots.filter((_, j) => j !== i))}
              >
                <X size={14} />
              </button>
            )}
          </div>
        ))}
        {slots.length < 4 && (
          <button className="btn justify-center py-1 text-sm" onClick={() => onChange([...slots, t("Night")])}>
            <Plus size={13} /> {t("Add a part")}
          </button>
        )}
      </div>
    </div>
  );
}
