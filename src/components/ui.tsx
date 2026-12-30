"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, Plus, X } from "lucide-react";
import { TAG_COLORS, isCustomColor, tagStyle, tagBg, tagFg } from "@/lib/constants";
import type { TagColor } from "@/lib/types";
import { t } from "@/lib/i18n";
import { useIsPhone } from "@/lib/useIsPhone";

/**
 * Lets you pull a bottom sheet down to close it. Spread the result on the sheet's grip or header; `sheet` is the
 * element that moves along.
 */
export function useSheetDrag(sheet: React.RefObject<HTMLElement | null>, onClose: () => void) {
  const start = useRef<{ y: number; at: number } | null>(null);
  const move = (y: number, animate: boolean) => {
    const el = sheet.current;
    if (!el) return;
    el.style.setProperty("transition", animate ? "transform 0.2s ease-out" : "none");
    el.style.setProperty("transform", y ? `translateY(${y}px)` : "none");
  };
  const end = (e: React.PointerEvent, cancelled: boolean) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dy = e.clientY - s.y;
    // Far enough, or a quick flick down.
    if (!cancelled && (dy > 110 || (dy > 30 && dy / (e.timeStamp - s.at) > 0.5))) onClose();
    else move(0, true);
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as Element).closest("button, input, textarea, a")) return;
      start.current = { y: e.clientY, at: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => start.current && move(Math.max(0, e.clientY - start.current.y), false),
    onPointerUp: (e: React.PointerEvent) => end(e, false),
    onPointerCancel: (e: React.PointerEvent) => end(e, true),
    style: { touchAction: "none" } as React.CSSProperties,
  };
}

/**
 * A small floating panel that closes when you click outside it or press Escape.
 * It is drawn on top of everything (so modals and cards can't cut it off) and
 * opens upward when there isn't room below. On phones it's a sheet at the bottom of the screen.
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
  const isPhone = useIsPhone();
  const drag = useSheetDrag(panel, () => setOpen(false));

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
      // A help bubble opened from inside this panel lives elsewhere in the page; clicking it keeps us open.
      if ((t as Element).closest?.("[data-keep-popover]")) return;
      // On phones a window opened from here is drawn on top of the page, outside this panel.
      if (isPhone && (t as Element).closest?.("[data-modal-open]")) return;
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
        isPhone &&
        createPortal(
          <div
            className="sheet-backdrop z-[62]"
            // The menu can sit in something you can tap or drag; what happens in here stays in here.
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div ref={panel} data-popover-panel className="sheet sheet-menu">
              <div className="sheet-grip" {...drag} />
              {children(() => setOpen(false))}
            </div>
          </div>,
          document.body,
        )}
      {open &&
        !isPhone &&
        pos &&
        createPortal(
          <div
            ref={panel}
            data-popover-panel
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
      className={`menu-item flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover ${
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

/** The window in front of all others. Not always the last one on the page: one with `top` goes over the rest. */
export function frontWindow() {
  const open = document.querySelectorAll("[data-modal-open]");
  return document.querySelector('[data-modal-open="top"]') ?? open[open.length - 1];
}

export function Modal({
  title,
  label,
  onClose,
  children,
  width = 480,
  top = false,
}: {
  title: React.ReactNode;
  /** Names the window when its title isn't plain text. */
  label?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
  /** Goes over every other window, also the one that asks how long you studied. */
  top?: boolean;
}) {
  const self = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const isPhone = useIsPhone();
  const drag = useSheetDrag(panel, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // With a window opened over another one, Escape closes only the top one.
      if (self.current && frontWindow() !== self.current) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // On phones it slides up from the bottom as a sheet you can pull down; from md up it's a centered dialog.
  if (isPhone)
    return createPortal(
      <div
        ref={self}
        data-modal-open={top ? "top" : ""}
        className={`sheet-backdrop ${top ? "z-[85]" : "z-[62]"} text-base font-normal tracking-normal normal-case text-text`}
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      >
        <div
          ref={panel}
          className="sheet modal-panel"
          role="dialog"
          aria-label={label ?? (typeof title === "string" ? title : undefined)}
        >
          <div className="sheet-head" {...drag}>
            <span className="sheet-grip" />
            <h2
              className={`app-title min-w-0 flex-1 text-xl font-semibold ${typeof title === "string" ? "truncate" : ""}`}
            >
              {title}
            </h2>
            <button className="sheet-close" onClick={onClose} aria-label={t("Close")}>
              <X size={17} />
            </button>
          </div>
          <div className="px-4 pt-1">{children}</div>
        </div>
      </div>,
      document.body,
    );

  return (
    <div
      ref={self}
      data-modal-open={top ? "top" : ""}
      className={`fixed inset-0 ${top ? "z-[85]" : "z-50"} flex items-end justify-center bg-black/30 text-base font-normal tracking-normal normal-case text-text sm:items-start sm:p-4 sm:pt-[10vh]`}
      onMouseDown={onClose}
    >
      <div
        className="modal-panel max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:max-h-[80vh] sm:rounded-xl"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}>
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

/**
 * The theme's named colors, plus one box for your own: the + opens a color picker
 * and the box then shows that color.
 */
export function ColorPicker({
  value,
  onChange,
  round = false,
}: {
  value: TagColor;
  onChange: (c: TagColor) => void;
  round?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    // "change" fires once the color dialog closes, so the choice is saved once.
    const el = inputRef.current;
    const onPick = () => el && onChangeRef.current(el.value as TagColor);
    el?.addEventListener("change", onPick);
    return () => el?.removeEventListener("change", onPick);
  }, []);
  const custom = isCustomColor(value) ? value : null;
  // Keep the color dialog on your own color, so opening it again starts there.
  useEffect(() => {
    if (custom && inputRef.current) inputRef.current.value = custom;
  }, [custom]);
  const shape = round ? "h-6 w-6 rounded-full" : "h-7 w-7 rounded-md";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          title={c}
          aria-pressed={value === c}
          className={`${shape} border-2 ${value === c ? "border-accent" : "border-transparent"}`}
          style={{ background: round ? tagFg(c) : tagBg(c) }}
        >
          {!round && (
            <span className="block text-xs font-semibold" style={{ color: tagFg(c) }}>
              {t("A")}
            </span>
          )}
        </button>
      ))}
      {/* One box for your own color: it takes the color you picked and keeps its plus. */}
      <label
        title={custom ? t("Your color {custom}. Click to change it.", { custom: custom }) : t("Pick your own color")}
        className={`${shape} relative flex cursor-pointer items-center justify-center border-2 ${
          custom ? "border-accent" : "border-dashed border-line text-muted hover:bg-hover"
        }`}
        style={
          custom
            ? { background: round ? tagFg(custom) : tagBg(custom), color: round ? "#fff" : tagFg(custom) }
            : undefined
        }
      >
        <Plus size={14} strokeWidth={custom ? 2.5 : 2} />
        <input
          ref={inputRef}
          type="color"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          defaultValue={custom ?? "#888888"}
          aria-label={t("Pick your own color")}
        />
      </label>
    </div>
  );
}

/** Text that turns into an input when clicked. Saves on Enter or blur. */
export function InlineEdit({
  value,
  onSave,
  className = "",
  placeholder = t("Untitled"),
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

/**
 * A small circled "?" that opens a short explanation. Keeps settings tidy: the title and the
 * control stay visible, the words live in here. Pass `more` for extra detail under the summary.
 */
export function Help({
  children,
  more,
  label = t("What does this do?"),
}: {
  children: React.ReactNode;
  more?: React.ReactNode;
  label?: string;
}) {
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  // Hovering shows it; clicking pins it open until you click elsewhere.
  const [pinned, setPinned] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const W = 260;

  useEffect(() => {
    if (!pos) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !panel.current?.contains(t)) {
        setPos(null);
        setPinned(false);
      }
    };
    // Window capture runs before the document listeners of a surrounding popover, so Escape only closes this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        e.stopPropagation();
        setPos(null);
        setPinned(false);
      }
    };
    const close = () => {
      setPos(null);
      setPinned(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [pos]);

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const w = Math.min(W, vw - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8));
    if (window.innerHeight - r.bottom > 200) setPos({ left, top: r.bottom + 6 });
    else setPos({ left, bottom: window.innerHeight - r.top + 6 });
  };
  const toggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pos && pinned) {
      setPos(null);
      setPinned(false);
      return;
    }
    setPinned(true);
    if (!pos) place();
  };
  const cancelHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  };
  const hoverIn = () => {
    cancelHide();
    if (!pos && window.matchMedia?.("(hover: hover)").matches) place();
  };
  const hoverOut = () => {
    cancelHide();
    if (!pinned) hideTimer.current = setTimeout(() => setPos(null), 150);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        onMouseEnter={hoverIn}
        onMouseLeave={hoverOut}
        aria-label={label}
        aria-expanded={!!pos}
        title={label}
        className={`inline-flex shrink-0 items-center justify-center rounded-full align-middle transition-colors hover:text-text ${pinned ? "text-accent" : pos ? "text-text" : "text-muted/70"}`}
      >
        <CircleHelp size={14} />
      </button>
      {pos &&
        createPortal(
          <div
            ref={panel}
            data-keep-popover
            role="tooltip"
            onMouseEnter={cancelHide}
            onMouseLeave={hoverOut}
            className="fixed z-[70] rounded-lg border border-line bg-surface p-3 text-left text-sm font-normal text-text normal-case shadow-lg"
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: Math.min(W, window.innerWidth - 16) }}
          >
            <div>{children}</div>
            {more && <div className="mt-2 border-t border-line pt-2 text-xs leading-relaxed text-muted">{more}</div>}
          </div>,
          document.body,
        )}
    </>
  );
}

/** A setting's name with its help "?" next to it. */
export function SettingTitle({
  children,
  help,
  more,
  icon,
  className = "mb-1 text-xs font-medium text-muted",
}: {
  children: React.ReactNode;
  help?: React.ReactNode;
  more?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      {icon}
      <span>{children}</span>
      {help && <Help more={more}>{help}</Help>}
    </div>
  );
}
