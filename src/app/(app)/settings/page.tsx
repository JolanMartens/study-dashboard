"use client";

import { askConfirm, confirmDelete } from "@/components/Dialogs";
import { useState } from "react";
import Link from "next/link";
import { Check, Compass, Download, FlaskConical, GraduationCap, Plus, Trash2 } from "lucide-react";
import { getBackend } from "@/lib/backend";
import { useData, nextSort } from "@/lib/data";
import { CONTEXT_TYPES } from "@/lib/constants";
import { FONTS, THEMES } from "@/lib/themes";
import type { Context, ContextType, TagColor } from "@/lib/types";
import { SortableList } from "@/components/Sortable";
import { ColorPicker, Field, InlineEdit, Modal, Popover, Tag } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";
import { COURSE_LAYOUTS, courseLayoutOf } from "@/components/courses/layouts";
import { TemplatePicker, useApplyTemplate } from "@/components/Onboarding";
import { START_TOUR_EVENT, TEMPLATES } from "@/lib/templates";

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

      <LessonsSection />

      <StartSection />

      <ContextsSection />

      <PrivacySection />
    </div>
  );
}

function LessonsSection() {
  const { profile, setProfile, courses, update } = useData();
  const on = !!profile?.lessons_default;
  return (
    <section className="mb-10">
      <h2 className="mb-1 font-semibold">Lessons</h2>
      <p className="mb-3 text-sm text-muted">
        Chapters are what you plan for your exams. Lessons are for keeping up during the year. Turn them on if you like
        to tick off each lesson after class.
      </p>
      <label className="flex items-start gap-2 py-1 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={on}
          onChange={(e) => {
            setProfile({ lessons_default: e.target.checked });
            // Every course follows this switch again; you can still change one course in its edit window.
            courses
              .filter((c) => c.track_lessons != null)
              .forEach((c) => update("courses", c.id, { track_lessons: null }));
          }}
        />
        <span>
          Track lessons in all my courses
          <span className="block text-xs text-muted">
            Each course card gets a Chapters | Lessons switch. You can turn it off for one course when you edit it.
          </span>
        </span>
      </label>
      <label className="flex items-start gap-2 py-1 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={!!profile?.lessons_from_timetable}
          onChange={(e) => setProfile({ lessons_from_timetable: e.target.checked })}
        />
        <span>
          Fill in lessons from my timetable
          <span className="block text-xs text-muted">
            Classes on your Timetable that belong to a course become lessons with their date, up to two weeks ahead.
            Lessons you delete don&apos;t come back.
          </span>
        </span>
      </label>
    </section>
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
          confirmDelete(`"${ctx.name}"`, "Tasks keep existing without a context.").then(
            (ok) => ok && remove("contexts", ctx.id),
          )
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

function PrivacySection() {
  const { exportData, deleteAccount, user } = useData();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kind = getBackend().reauthKind();

  const download = () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `studydough-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      await deleteAccount(kind === "password" ? password : undefined);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      setErr(
        code === "auth/invalid-credential" || code === "auth/wrong-password"
          ? "That password isn't right."
          : code === "auth/popup-closed-by-user"
            ? "The Google window was closed. Try again to confirm it's you."
            : e instanceof Error
              ? e.message
              : "Something went wrong.",
      );
      setBusy(false);
    }
  };

  return (
    <section className="mt-10 border-t border-line pt-8">
      <h2 className="mb-1 font-semibold">Privacy &amp; your data</h2>
      <p className="mb-4 text-sm text-muted">
        Read how your data is handled in the{" "}
        <Link href="/privacypolicy" className="text-accent underline">
          privacy policy
        </Link>
        . You can take all your data with you or delete your account at any time.
      </p>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={download}>
          <Download size={14} /> Download my data
        </button>
        <button className="btn text-danger" onClick={() => setConfirming(true)}>
          <Trash2 size={14} /> Delete my account
        </button>
      </div>
      {confirming && (
        <Modal title="Delete your account?" onClose={() => !busy && setConfirming(false)} width={440}>
          <p className="mb-3 text-sm">
            This permanently deletes your account ({user?.email}) and everything in it: tasks, courses, chapters, notes,
            exams, your plan, widgets, photos, study time, your Social summary and courses you shared. It can&apos;t be
            undone.
          </p>
          <p className="mb-3 text-sm text-muted">Tip: download your data first if you want to keep a copy.</p>
          <Field label='Type "delete" to confirm'>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </Field>
          {kind === "password" && (
            <Field label="Your password">
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          )}
          {kind === "google" && (
            <p className="mb-3 text-xs text-muted">A Google window will ask you to confirm it&apos;s you.</p>
          )}
          {err && <p className="mb-2 text-sm text-danger">{err}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </button>
            <button
              className="btn btn-primary !bg-[var(--danger)]"
              disabled={busy || typed.trim().toLowerCase() !== "delete" || (kind === "password" && !password)}
              onClick={remove}
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function StartSection() {
  const applyTemplate = useApplyTemplate();
  const [pick, setPick] = useState("student");
  const [done, setDone] = useState(false);
  return (
    <section className="mb-10">
      <h2 className="mb-1 font-semibold">Getting started</h2>
      <p className="mb-3 text-sm text-muted">
        Take the tour again, or start over with one of the starter layouts. A layout replaces the widgets on your
        dashboard; your courses, tasks and other data stay.
      </p>
      <button className="btn mb-4" onClick={() => window.dispatchEvent(new Event(START_TOUR_EVENT))}>
        <Compass size={14} /> Show the tour
      </button>
      <TemplatePicker value={pick} onChange={setPick} />
      <div className="mt-3 flex items-center gap-3">
        <button
          className="btn"
          onClick={async () => {
            const t = TEMPLATES.find((x) => x.id === pick);
            if (
              !t ||
              !(await askConfirm(`Use the “${t.name}” layout?`, {
                body: "This replaces the widgets on your dashboard.",
                ok: "Replace widgets",
              }))
            )
              return;
            applyTemplate(t);
            setDone(true);
            setTimeout(() => setDone(false), 2500);
          }}
        >
          Apply layout
        </button>
        {done && (
          <span className="flex items-center gap-1 text-sm text-muted">
            <Check size={14} /> Done. Have a look at your dashboard.
          </span>
        )}
      </div>
    </section>
  );
}
