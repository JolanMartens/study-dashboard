"use client";

import { useCallback, useMemo, useState } from "react";
import { Check, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useData } from "@/lib/data";
import { confirmDelete, askConfirm } from "./Dialogs";
import { InlineEdit } from "./ui";
import { PRESET_PROFILE_KEYS, isFocusZone, type LayoutPreset, type Profile, type Widget } from "@/lib/types";
import { t } from "@/lib/i18n";

const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * Saving and switching layout presets. A preset holds every widget (dashboard sidebars and bars,
 * and My Day's own sidebar) plus the layout settings, so one click swaps both pages at once.
 */
export function useLayoutPresets() {
  const { profile, setProfile, widgets, insert, update, remove } = useData();
  const presets = useMemo(() => profile?.layout_presets ?? [], [profile?.layout_presets]);

  const snapshot = useCallback(
    (id: string, name: string): LayoutPreset => {
      const p: Partial<Profile> = {};
      // Settings you never changed are saved as null, so switching back resets them to the default.
      for (const k of PRESET_PROFILE_KEYS) Object.assign(p, { [k]: profile?.[k] ?? null });
      return {
        id,
        name,
        // Focus mode isn't part of a layout: its widgets stay the same in every preset.
        widgets: widgets
          .filter((w) => !isFocusZone(w.zone))
          .map((w) => ({
            id: w.id,
            type: w.type,
            zone: w.zone,
            config: (w.config ?? {}) as Record<string, unknown>,
            ...(w.w != null ? { w: w.w } : {}),
            ...(w.h != null ? { h: w.h } : {}),
            sort: w.sort,
          })),
        profile: p as LayoutPreset["profile"],
        saved_at: new Date().toISOString(),
      };
    },
    [profile, widgets],
  );

  const save = useCallback(
    (name: string) => {
      const p = snapshot(newId(), name.trim() || t("My layout"));
      setProfile({ layout_presets: [...presets, p], layout_preset_active: p.id });
      return p;
    },
    [snapshot, presets, setProfile],
  );

  /** Overwrites a preset with what's on screen now. */
  const overwrite = useCallback(
    (id: string) => {
      const old = presets.find((p) => p.id === id);
      if (!old) return;
      setProfile({
        layout_presets: presets.map((p) => (p.id === id ? snapshot(id, old.name) : p)),
        layout_preset_active: id,
      });
    },
    [presets, snapshot, setProfile],
  );

  const apply = useCallback(
    (id: string) => {
      const preset = presets.find((p) => p.id === id);
      if (!preset) return;
      // Before switching away, remember how the current preset looks now, so switching back
      // brings back your latest changes (and notes you wrote in a widget).
      const active = profile?.layout_preset_active;
      const kept = presets.map((p) =>
        p.id === active && p.id !== id ? snapshot(p.id, p.name) : { ...p, widgets: p.widgets.map((w) => ({ ...w })) },
      );
      const byId = new Map(widgets.map((w) => [w.id, w]));
      const wanted = new Set(preset.widgets.map((w) => w.id));
      widgets
        .filter((w) => !isFocusZone(w.zone) && !wanted.has(w.id))
        .forEach((w) => remove("widgets", w.id, { silent: true }));
      for (const w of preset.widgets) {
        const place = { zone: w.zone ?? "right", sort: w.sort, w: w.w ?? null, h: w.h ?? null };
        const live = byId.get(w.id);
        if (live) update("widgets", w.id, place as unknown as Partial<Widget>);
        else {
          const row = insert("widgets", { type: w.type, config: w.config, ...place } as unknown as Partial<Widget>);
          // The widget gets a new id; point the preset at it so the next switch finds it again.
          kept.forEach((p) =>
            p.widgets.forEach((pw) => {
              if (pw.id === w.id) pw.id = row.id;
            }),
          );
        }
      }
      setProfile({ ...preset.profile, layout_presets: kept, layout_preset_active: id });
    },
    [presets, profile, widgets, snapshot, insert, update, remove, setProfile],
  );

  const rename = useCallback(
    (id: string, name: string) =>
      setProfile({ layout_presets: presets.map((p) => (p.id === id ? { ...p, name } : p)) }),
    [presets, setProfile],
  );

  const del = useCallback(
    (id: string) =>
      setProfile({
        layout_presets: presets.filter((p) => p.id !== id),
        ...(profile?.layout_preset_active === id ? { layout_preset_active: null } : {}),
      }),
    [presets, profile, setProfile],
  );

  return { presets, active: profile?.layout_preset_active ?? null, save, overwrite, apply, rename, del };
}

/** The list of presets in Settings: switch, update, rename, delete, and save the current one. */
export function LayoutPresetList() {
  const { presets, active, save, overwrite, apply, rename, del } = useLayoutPresets();
  const [name, setName] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const done = (id: string) => {
    setFlash(id);
    setTimeout(() => setFlash(null), 2000);
  };

  return (
    <div className="space-y-2">
      {presets.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {presets.map((p) => (
            <li key={p.id} className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <InlineEdit
                  value={p.name}
                  onSave={(v) => v.trim() && rename(p.id, v.trim())}
                  className="text-sm font-medium"
                />
                <div className="text-xs text-muted">
                  {t("{length} dashboard widgets · {length2} on My Day", {
                    length: p.widgets.filter((w) => w.zone !== "day").length,
                    length2: p.widgets.filter((w) => w.zone === "day").length,
                  })}
                </div>
              </div>
              {flash === p.id && <Check size={14} className="text-accent" />}
              {active === p.id ? (
                <span className="rounded-full bg-hover px-2 py-0.5 text-xs text-muted">{t("In use")}</span>
              ) : (
                <button
                  className="btn py-1 text-sm"
                  onClick={() => {
                    apply(p.id);
                    done(p.id);
                  }}
                >
                  {t("Switch")}
                </button>
              )}
              <button
                className="icon-btn"
                title={t("Save what's on screen now into this preset")}
                aria-label={t("Update {name}", { name: p.name })}
                onClick={async () => {
                  if (
                    await askConfirm(t("Update “{name}”?", { name: p.name }), {
                      body: t("It will remember your dashboard and My Day exactly as they are now."),
                      ok: t("Update"),
                    })
                  ) {
                    overwrite(p.id);
                    done(p.id);
                  }
                }}
              >
                <RefreshCw size={14} />
              </button>
              <button
                className="icon-btn"
                title={t("Delete preset")}
                aria-label={t("Delete {name}", { name: p.name })}
                onClick={async () => (await confirmDelete(`“${p.name}”`)) && del(p.id)}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          done(save(name).id);
          setName("");
        }}
      >
        <input
          className="input flex-1"
          placeholder={presets.length ? t("Name, e.g. Normal week") : t("Name, e.g. Exam period")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn" disabled={!name.trim()}>
          <Plus size={14} /> {t("Save current layout")}
        </button>
      </form>
    </div>
  );
}
