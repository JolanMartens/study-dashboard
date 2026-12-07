"use client";

import { useState } from "react";
import { Check, FlaskConical, GraduationCap, Plus, Trash2 } from "lucide-react";
import { useData, nextSort } from "@/lib/data";
import { CONTEXT_TYPES } from "@/lib/constants";
import { FONTS, THEMES } from "@/lib/themes";
import type { Context, ContextType, TagColor } from "@/lib/types";
import { SortableList } from "@/components/Sortable";
import { ColorPicker, InlineEdit, Popover, Tag, confirmDelete } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";
import { COURSE_LAYOUTS, courseLayoutOf } from "@/components/courses/layouts";

export default function SettingsPage() {
  const { profile, setProfile } = useData();
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="page-title mb-8 text-3xl font-bold">Settings</h1>

      <section className="mb-10">
        <h2 className="mb-1 font-semibold">Theme</h2>
        <p className="mb-3 text-sm text-muted">New themes can be added in src/app/themes.css.</p>
        <div className="flex flex-wrap gap-3">
          {THEMES.map((t) => (
            <button
              key={t.id}
              data-theme={t.id}
              onClick={() => setProfile({ theme: t.id })}
              className={`w-36 rounded-lg border-2 p-3 text-left ${profile?.theme === t.id ? "border-accent" : "border-line"}`}
              style={{ background: "var(--bg)", color: "var(--text)" }}
            >
              <div className="mb-2 flex gap-1">
                {(["todo", "active", "ready", "mastered"] as const).map((s) => (
                  <span key={s} className="h-3 flex-1 rounded-sm" style={{ background: `var(--st-${s})` }} />
                ))}
              </div>
              <span className="flex items-center gap-1 text-sm font-medium">
                {t.name}
                {profile?.theme === t.id && <Check size={14} />}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-semibold">Font</h2>
        <div className="flex gap-3">
          {FONTS.map((f) => {
            const active = (profile?.font ?? "default") === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setProfile({ font: f.id })}
                className={`flex w-24 flex-col items-center rounded-lg border-2 py-3 ${active ? "border-accent" : "border-line"}`}
              >
                <span className="text-2xl" style={{ fontFamily: f.css }}>
                  {f.sample}
                </span>
                <span className="mt-1 text-xs text-muted">{f.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-semibold">Icons</h2>
        <div className="flex gap-3">
          {(["regular", "bold"] as const).map((w) => {
            const active = (profile?.icon_weight ?? "regular") === w;
            return (
              <button
                key={w}
                onClick={() => setProfile({ icon_weight: w })}
                className={`flex w-24 flex-col items-center rounded-lg border-2 py-3 ${active ? "border-accent" : "border-line"}`}
              >
                <span className="flex gap-1 text-text">
                  <GraduationCap size={22} strokeWidth={w === "bold" ? 2.75 : 2} />
                  <FlaskConical size={22} strokeWidth={w === "bold" ? 2.75 : 2} />
                </span>
                <span className="mt-1 text-xs capitalize text-muted">{w}</span>
              </button>
            );
          })}
        </div>
      </section>

      <LayoutSection />

      <ContextsSection />
    </div>
  );
}

function ContextsSection() {
  const { contexts, insert, reorder } = useData();
  const [name, setName] = useState("");
  const [type, setType] = useState<ContextType>("personal");

  const add = () => {
    if (!name.trim()) return;
    insert("contexts", {
      name: name.trim(),
      type,
      icon: "📌",
      color: "gray",
      sort: nextSort(contexts),
    });
    setName("");
  };

  return (
    <section>
      <h2 className="mb-1 font-semibold">Contexts</h2>
      <p className="mb-3 text-sm text-muted">
        Contexts are the labels you pick for a task, next to your courses. For example Personal, Chores, Lab prep or
        Bachelor project. Your courses show up automatically, so you don&apos;t need to add them here.
      </p>
      <SortableList
        items={contexts}
        onReorder={(ids) => reorder("contexts", ids)}
        className="mb-3 flex flex-col gap-1"
        renderItem={(c, handle) => <ContextRow ctx={c} handle={handle} />}
      />
      <div className="flex gap-2">
        <input
          className="input"
          placeholder="New context name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <select className="input w-36" value={type} onChange={(e) => setType(e.target.value as ContextType)}>
          {CONTEXT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={add}>
          <Plus size={14} /> Add
        </button>
      </div>
    </section>
  );
}

function ContextRow({ ctx, handle }: { ctx: Context; handle: React.ReactNode }) {
  const { update, remove } = useData();
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface p-2">
      {handle}
      <IconPicker size="sm" value={ctx.icon} onChange={(icon) => update("contexts", ctx.id, { icon })} />
      <div className="min-w-0 flex-1 truncate">
        <InlineEdit value={ctx.name} onSave={(name) => update("contexts", ctx.id, { name })} className="text-sm" />
      </div>
      <select
        className="input w-32 py-1 text-sm"
        value={ctx.type}
        onChange={(e) => update("contexts", ctx.id, { type: e.target.value as ContextType })}
      >
        {CONTEXT_TYPES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
      <Popover
        width={250}
        align="right"
        trigger={({ toggle }) => (
          <button onClick={toggle} title="Color" className="flex h-8 items-center rounded-md px-1 hover:bg-hover">
            <Tag color={ctx.color}>Aa</Tag>
          </button>
        )}
      >
        {() => (
          <div className="p-2">
            <ColorPicker value={ctx.color} onChange={(color: TagColor) => update("contexts", ctx.id, { color })} />
          </div>
        )}
      </Popover>
      <button
        className="icon-btn"
        title="Delete"
        onClick={() =>
          confirmDelete(`"${ctx.name}" (tasks keep existing without a context)`) && remove("contexts", ctx.id)
        }
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

function Toggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`}
        />
      </button>
      <span className="text-sm">
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function LayoutSection() {
  const { profile, setProfile } = useData();
  const layout = courseLayoutOf(profile);
  return (
    <section className="mb-10">
      <h2 className="mb-1 font-semibold">Layout</h2>
      <p className="mb-3 text-sm text-muted">
        Drag widgets by their grip to move them, also between sidebars and bars. Drag a widget&apos;s bottom-right
        corner to resize it, and a sidebar&apos;s inner edge to make it wider.
      </p>
      <div className="mb-4">
        <div className="mb-1.5 text-sm font-medium">Widget areas</div>
        <Toggle on={!!profile?.left_bar} onChange={(v) => setProfile({ left_bar: v })} label="Left sidebar" />
        <Toggle
          on={!!profile?.top_bar}
          onChange={(v) => setProfile({ top_bar: v })}
          label="Top bar"
          hint="Widgets side by side above the dashboard"
        />
        <Toggle
          on={!!profile?.bottom_bar}
          onChange={(v) => setProfile({ bottom_bar: v })}
          label="Bottom bar"
          hint="Widgets side by side below your courses"
        />
        <p className="mt-1 text-xs text-muted">
          Turning an area off moves its widgets to the right sidebar until you turn it back on.
        </p>
      </div>
      <div className="mb-4">
        <div className="mb-1.5 text-sm font-medium">Course cards</div>
        <div className="flex flex-wrap gap-1">
          {COURSE_LAYOUTS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setProfile({ course_layout: id })}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
                layout === id ? "border-accent bg-hover font-medium" : "border-line"
              }`}
            >
              <Icon size={14} /> {label.replace(" (cards pack together)", "")}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-sm font-medium">Density</div>
        <div className="flex gap-1">
          {(["comfortable", "compact"] as const).map((d) => (
            <button
              key={d}
              onClick={() => setProfile({ density: d })}
              className={`rounded-md border px-3 py-1.5 text-sm capitalize ${
                (profile?.density ?? "comfortable") === d ? "border-accent bg-hover font-medium" : "border-line"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
