"use client";

import { useEffect, useState } from "react";
import { BarChart3, CheckSquare, Clock, Image as ImageIcon, Link2, Plus, Settings2, Trash2, X } from "lucide-react";
import { useData } from "@/lib/data";
import { supabaseBrowser } from "@/lib/supabase/client";
import { uid } from "@/lib/dates";
import type { ChecklistItem, LinkItem, Widget, WidgetConfigs, WidgetType } from "@/lib/types";
import { SortableList } from "../Sortable";
import { EmojiPicker, Field, MenuItem, Modal, Popover } from "../ui";
import { CountdownView } from "./Countdown";
import { ProgressChart } from "./ProgressChart";

const WIDGET_TYPES: { type: WidgetType; label: string; icon: React.ElementType; hint: string }[] = [
  { type: "image", label: "Image", icon: ImageIcon, hint: "A photo or picture" },
  { type: "countdown", label: "Semester countdown", icon: Clock, hint: "Weeks and days left" },
  { type: "links", label: "Link buttons", icon: Link2, hint: "Quick links to other sites" },
  { type: "progress", label: "Progress chart", icon: BarChart3, hint: "Chapters per course" },
  { type: "checklist", label: "Checklist", icon: CheckSquare, hint: "A small to-do list" },
];

export function Sidebar() {
  const { widgets, reorder, addWidget } = useData();
  return (
    <div className="flex flex-col gap-4">
      <SortableList
        items={widgets}
        onReorder={(ids) => reorder("widgets", ids)}
        className="flex flex-col gap-4"
        renderItem={(w, handle) => <WidgetFrame widget={w} handle={handle} />}
      />
      <Popover
        width={260}
        trigger={({ toggle }) => (
          <button className="btn w-full justify-center border-dashed text-muted" onClick={toggle}>
            <Plus size={14} /> Add widget
          </button>
        )}
      >
        {(close) =>
          WIDGET_TYPES.map(({ type, label, icon: Icon, hint }) => (
            <MenuItem
              key={type}
              onClick={() => {
                addWidget(type, type === "countdown" ? { useTerm: true } : {});
                close();
              }}
            >
              <Icon size={16} className="text-muted" />
              <span>
                {label}
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </MenuItem>
          ))
        }
      </Popover>
    </div>
  );
}

function WidgetFrame({ widget, handle }: { widget: Widget; handle: React.ReactNode }) {
  const { remove } = useData();
  const [editing, setEditing] = useState(false);
  const def = WIDGET_TYPES.find((t) => t.type === widget.type)!;

  return (
    <div className="relative">
      <div className="absolute -top-3 right-1 z-10 flex items-center gap-0.5 rounded-md border border-line bg-surface px-1 py-0.5 opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
        {handle}
        <button className="icon-btn" title="Edit widget" onClick={() => setEditing(true)}>
          <Settings2 size={14} />
        </button>
        <button
          className="icon-btn"
          title="Remove widget"
          onClick={() =>
            window.confirm(`Remove the ${def.label.toLowerCase()} widget?`) && remove("widgets", widget.id)
          }
        >
          <Trash2 size={14} />
        </button>
      </div>
      <WidgetBody widget={widget} onEdit={() => setEditing(true)} />
      {editing && (
        <Modal title={`Edit ${def.label.toLowerCase()}`} onClose={() => setEditing(false)}>
          <WidgetEditor widget={widget} onDone={() => setEditing(false)} />
        </Modal>
      )}
    </div>
  );
}

function useConfig<T extends WidgetType>(widget: Widget) {
  const { update } = useData();
  const config = widget.config as WidgetConfigs[T];
  const set = (patch: Partial<WidgetConfigs[T]>) =>
    update("widgets", widget.id, { config: { ...config, ...patch } } as Partial<Widget>);
  return [config, set] as const;
}

// ------------------------------------------------------------------
// Widget bodies
// ------------------------------------------------------------------

function WidgetBody({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  switch (widget.type) {
    case "image":
      return <ImageWidget widget={widget} onEdit={onEdit} />;
    case "countdown":
      return <CountdownWidget widget={widget} onEdit={onEdit} />;
    case "links":
      return <LinksWidget widget={widget} onEdit={onEdit} />;
    case "progress":
      return <ProgressWidget widget={widget} />;
    case "checklist":
      return <ChecklistWidget widget={widget} />;
  }
}

function useImageSrc(cfg: WidgetConfigs["image"]) {
  // Uploaded images live in a private bucket, so we ask for a temporary link.
  const [signed, setSigned] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!cfg.path) return;
    const path = cfg.path;
    supabaseBrowser()
      .storage.from("images")
      .createSignedUrl(path, 60 * 60 * 24)
      .then(({ data }) => setSigned({ path, url: data?.signedUrl ?? null }));
  }, [cfg.path]);
  if (cfg.path) return signed?.path === cfg.path ? signed.url : null;
  return cfg.url ?? null;
}

function ImageWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["image"];
  const src = useImageSrc(cfg);
  if (!src) {
    return (
      <button onClick={onEdit} className="card flex h-40 w-full items-center justify-center text-sm text-muted">
        <ImageIcon size={16} className="mr-2" /> Add an image
      </button>
    );
  }
  if (cfg.rotate) {
    return (
      <div className="flex justify-center py-3">
        <div className="rotate-[-4deg] bg-white p-3 pb-10 shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="max-h-72 w-full object-cover" />
        </div>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="w-full rounded-xl object-cover" />;
}

function CountdownWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const { activeTerm } = useData();
  const cfg = widget.config as WidgetConfigs["countdown"];
  const useTerm = cfg.useTerm ?? true;
  const start = useTerm ? activeTerm?.start_date : cfg.start;
  const end = useTerm ? activeTerm?.end_date : cfg.end;
  if (!start || !end) {
    return (
      <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
        <Clock size={18} className="mx-auto mb-2" />
        {useTerm
          ? `Set start and end dates for ${activeTerm?.name ?? "the semester"} on the Courses page, or pick custom dates.`
          : "Pick a start and end date."}
      </button>
    );
  }
  return <CountdownView title={cfg.title} start={start} end={end} bg={cfg.bg} color={cfg.color} />;
}

function LinksWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["links"];
  const items = cfg.items ?? [];
  return (
    <div className="card p-3">
      {cfg.title && <h3 className="mb-2 px-1 text-sm font-semibold">{cfg.title}</h3>}
      {items.length === 0 ? (
        <button onClick={onEdit} className="w-full py-3 text-sm text-muted">
          <Link2 size={15} className="mr-1 inline" /> Add your first link
        </button>
      ) : (
        <div className="flex flex-col items-start gap-1.5">
          {items.map((l) => (
            <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="btn py-1 text-sm">
              <span>{l.icon}</span>
              {l.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function ProgressWidget({ widget }: { widget: Widget }) {
  const { activeTerm, coursesForTerm, chapters } = useData();
  const cfg = widget.config as WidgetConfigs["progress"];
  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || "Progress"}</h3>
      <ProgressChart courses={coursesForTerm(activeTerm)} chapters={chapters} />
    </div>
  );
}

function ChecklistWidget({ widget }: { widget: Widget }) {
  const [cfg, set] = useConfig<"checklist">(widget);
  const items = cfg.items ?? [];
  const [draft, setDraft] = useState("");
  const setItems = (next: ChecklistItem[]) => set({ items: next });

  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || "Checklist"}</h3>
      {items.map((it) => (
        <div key={it.id} className="group/item flex items-center gap-2 py-0.5 text-sm">
          <input
            type="checkbox"
            checked={it.done}
            onChange={() => setItems(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span className={`flex-1 ${it.done ? "text-muted line-through" : ""}`}>{it.text}</span>
          <button
            className="icon-btn opacity-0 group-hover/item:opacity-100"
            onClick={() => setItems(items.filter((x) => x.id !== it.id))}
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <input
        className="mt-1 w-full bg-transparent text-sm outline-none placeholder:text-muted"
        placeholder="+ Add item"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            setItems([...items, { id: uid(), text: draft.trim(), done: false }]);
            setDraft("");
          }
        }}
      />
      {items.some((i) => i.done) && (
        <button
          className="mt-2 text-xs text-muted hover:underline"
          onClick={() => setItems(items.filter((i) => !i.done))}
        >
          Clear checked
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// Editors
// ------------------------------------------------------------------

function WidgetEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  switch (widget.type) {
    case "image":
      return <ImageEditor widget={widget} />;
    case "countdown":
      return <CountdownEditor widget={widget} />;
    case "links":
      return <LinksEditor widget={widget} />;
    case "progress":
    case "checklist":
      return <TitleEditor widget={widget} onDone={onDone} />;
  }
}

function TitleEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  const [cfg, set] = useConfig<"progress">(widget);
  return (
    <Field label="Title">
      <input
        className="input"
        defaultValue={cfg.title ?? ""}
        onBlur={(e) => set({ title: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && onDone()}
      />
    </Field>
  );
}

function ImageEditor({ widget }: { widget: Widget }) {
  const { user } = useData();
  const [cfg, set] = useConfig<"image">(widget);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!user) return;
    if (file.size > 5 * 1024 * 1024) return setErr("Please pick an image under 5 MB.");
    setBusy(true);
    setErr(null);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/${uid()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from("images").upload(path, file, { contentType: file.type });
    setBusy(false);
    if (error) return setErr(error.message);
    if (cfg.path) supabaseBrowser().storage.from("images").remove([cfg.path]);
    set({ path, url: undefined });
  };

  return (
    <div>
      <Field label="Upload an image">
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
      </Field>
      {busy && <p className="mb-3 text-sm text-muted">Uploading…</p>}
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      <Field label="…or paste an image link">
        <input
          className="input"
          placeholder="https://…"
          defaultValue={cfg.url ?? ""}
          onBlur={(e) =>
            e.target.value !== (cfg.url ?? "") && set({ url: e.target.value || undefined, path: undefined })
          }
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.rotate} onChange={(e) => set({ rotate: e.target.checked })} />
        Polaroid style (white frame, slightly tilted)
      </label>
    </div>
  );
}

const COUNTDOWN_PRESETS = [
  { bg: "#3b82f6", color: "#ffffff", name: "Blue" },
  { bg: "#ffffff", color: "#111827", name: "White" },
  { bg: "#1e293b", color: "#ffffff", name: "Dark" },
  { bg: "#16a34a", color: "#ffffff", name: "Green" },
  { bg: "#0f172a", color: "#38bdf8", name: "Night" },
];

function CountdownEditor({ widget }: { widget: Widget }) {
  const { activeTerm } = useData();
  const [cfg, set] = useConfig<"countdown">(widget);
  const useTerm = cfg.useTerm ?? true;
  return (
    <div>
      <Field label="Small title above the numbers (optional)">
        <input className="input" defaultValue={cfg.title ?? ""} onBlur={(e) => set({ title: e.target.value })} />
      </Field>
      <div className="mb-3">
        <span className="mb-1 block text-xs font-medium text-muted">Dates</span>
        <label className="mb-1 flex items-center gap-2 text-sm">
          <input type="radio" checked={useTerm} onChange={() => set({ useTerm: true })} />
          Use the selected semester ({activeTerm?.name ?? "none"}). Set its dates on the Courses page.
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" checked={!useTerm} onChange={() => set({ useTerm: false })} />
          Custom dates
        </label>
        {!useTerm && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="First day">
              <input
                type="date"
                className="input"
                value={cfg.start ?? ""}
                onChange={(e) => set({ start: e.target.value })}
              />
            </Field>
            <Field label="Last day">
              <input
                type="date"
                className="input"
                value={cfg.end ?? ""}
                onChange={(e) => set({ end: e.target.value })}
              />
            </Field>
          </div>
        )}
      </div>
      <span className="mb-1 block text-xs font-medium text-muted">Colors</span>
      <div className="mb-3 flex flex-wrap gap-2">
        {COUNTDOWN_PRESETS.map((p) => (
          <button
            key={p.name}
            className="rounded-md border border-line px-3 py-1 text-xs"
            style={{ background: p.bg, color: p.color }}
            onClick={() => set({ bg: p.bg, color: p.color })}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Background">
          <input
            type="color"
            className="h-9 w-full"
            value={cfg.bg ?? "#3b82f6"}
            onChange={(e) => set({ bg: e.target.value })}
          />
        </Field>
        <Field label="Text">
          <input
            type="color"
            className="h-9 w-full"
            value={cfg.color ?? "#ffffff"}
            onChange={(e) => set({ color: e.target.value })}
          />
        </Field>
      </div>
    </div>
  );
}

function LinksEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useConfig<"links">(widget);
  const items = cfg.items ?? [];
  const setItems = (next: LinkItem[]) => set({ items: next });
  const patch = (id: string, p: Partial<LinkItem>) => setItems(items.map((l) => (l.id === id ? { ...l, ...p } : l)));

  return (
    <div>
      <Field label="Title (optional)">
        <input className="input" defaultValue={cfg.title ?? ""} onBlur={(e) => set({ title: e.target.value })} />
      </Field>
      <span className="mb-1 block text-xs font-medium text-muted">Links</span>
      <SortableList
        items={items}
        onReorder={(ids) => setItems(ids.map((id) => items.find((l) => l.id === id)!))}
        className="mb-2 flex flex-col gap-2"
        renderItem={(l, handle) => (
          <div className="flex items-center gap-2">
            {handle}
            <EmojiPicker value={l.icon} onChange={(icon) => patch(l.id, { icon })} />
            <input
              className="input w-28"
              placeholder="Label"
              defaultValue={l.label}
              onBlur={(e) => patch(l.id, { label: e.target.value })}
            />
            <input
              className="input flex-1"
              placeholder="https://…"
              defaultValue={l.url}
              onBlur={(e) => patch(l.id, { url: normalizeUrl(e.target.value) })}
            />
            <button className="icon-btn" onClick={() => setItems(items.filter((x) => x.id !== l.id))}>
              <Trash2 size={14} />
            </button>
          </div>
        )}
      />
      <button
        className="btn text-sm"
        onClick={() => setItems([...items, { id: uid(), label: "New link", url: "https://", icon: "🔗" }])}
      >
        <Plus size={14} /> Add link
      </button>
    </div>
  );
}

function normalizeUrl(v: string) {
  const s = v.trim();
  if (!s) return s;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
