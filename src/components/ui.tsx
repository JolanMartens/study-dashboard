"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { TAG_COLORS, tagStyle } from "@/lib/constants";
import type { TagColor } from "@/lib/types";

/**
 * A small floating panel that closes when you click outside it or press Escape.
 * It is drawn on top of everything (so modals and cards can't cut it off) and
 * opens upward when there isn't room below.
 */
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
  const [pos, setPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - 16);
    let left = align === "right" ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, vw - w - 8));
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    if (below >= 320 || below >= above) setPos({ left, top: r.bottom + 4, maxHeight: below - 4 });
    else setPos({ left, bottom: vh - r.top + 4, maxHeight: above - 4 });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onMove = () => place();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = () => {
    if (!open) place();
    setOpen((o) => !o);
  };

  return (
    <div ref={ref} className={`relative ${className}`}>
      {/* toggle only reads the ref when clicked, not while rendering */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {trigger({ open, toggle })}
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            className="fixed z-[60] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
            style={{
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              width: Math.min(width, window.innerWidth - 16),
              maxHeight: pos.maxHeight,
            }}
          >
            {children(() => setOpen(false))}
          </div>,
          document.body,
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
    <div
      data-modal-open
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-[10vh]"
      onMouseDown={onClose}
    >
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
