"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { EMOJI_CHOICES, TAG_COLORS, tagStyle } from "@/lib/constants";
import type { TagColor } from "@/lib/types";

/** A small floating panel that closes when you click outside it or press Escape. */
export function Popover({
  trigger,
  children,
  align = "left",
  width = 220,
  className = "",
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: "left" | "right";
  width?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          className={`absolute z-40 mt-1 rounded-lg border border-line bg-surface p-1 shadow-lg ${
            align === "right" ? "right-0" : "left-0"
          }`}
          style={{ width }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  active,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${
        active ? "bg-hover" : ""
      } ${danger ? "text-danger" : ""}`}
    >
      {children}
    </button>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pb-1 pt-2 text-xs font-medium text-muted">{children}</div>;
}

export function Modal({
  title,
  onClose,
  children,
  width = 480,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-[10vh]" onMouseDown={onClose}>
      <div
        className="max-h-[80vh] w-full overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export function Tag({ color, children }: { color: TagColor; children: React.ReactNode }) {
  return (
    <span className="tag" style={tagStyle(color)}>
      {children}
    </span>
  );
}

export function ColorPicker({ value, onChange }: { value: TagColor; onChange: (c: TagColor) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          title={c}
          className={`h-7 w-7 rounded-md border-2 ${value === c ? "border-accent" : "border-transparent"}`}
          style={{ background: `var(--tag-${c}-bg)` }}
        >
          <span className="block text-xs font-semibold" style={{ color: `var(--tag-${c}-fg)` }}>
            A
          </span>
        </button>
      ))}
    </div>
  );
}

export function EmojiPicker({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <Popover
      width={280}
      trigger={({ toggle }) => (
        <button type="button" className="btn h-9 w-12 justify-center text-lg" onClick={toggle} title="Pick an icon">
          {value || "📌"}
        </button>
      )}
    >
      {(close) => (
        <div className="p-1">
          <div className="grid grid-cols-8 gap-1">
            {EMOJI_CHOICES.map((e) => (
              <button
                key={e}
                type="button"
                className="rounded p-1 text-lg hover:bg-hover"
                onClick={() => {
                  onChange(e);
                  close();
                }}
              >
                {e}
              </button>
            ))}
          </div>
          <input
            className="input mt-2"
            placeholder="Or paste any emoji"
            maxLength={8}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") {
                const v = (ev.target as HTMLInputElement).value.trim();
                if (v) onChange(v);
                close();
              }
            }}
          />
        </div>
      )}
    </Popover>
  );
}

/** Text that turns into an input when clicked. Saves on Enter or blur. */
export function InlineEdit({
  value,
  onSave,
  className = "",
  placeholder = "Untitled",
}: {
  value: string;
  onSave: (v: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <span
        className={`cursor-text ${className} ${value ? "" : "text-muted"}`}
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
      >
        {value || placeholder}
      </span>
    );
  }
  const commit = () => {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== value) onSave(v);
  };
  return (
    <input
      autoFocus
      className={`w-full rounded bg-transparent outline-none ring-1 ring-accent ${className}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
    />
  );
}

export function confirmDelete(what: string) {
  return window.confirm(`Delete ${what}? This can't be undone.`);
}
