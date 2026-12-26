"use client";

/** The building blocks of the phone design: page headers, switches, chips and list rows. */
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useData } from "@/lib/data";
import { FestiveLights } from "../festive/Festive";
import { t } from "@/lib/i18n";

/** Opens the sheet with your profile, stats, settings and search (see YouSheet). */
export const YOU_EVENT = "mobile:you";
/** Opens the + sheet. */
export const QUICK_ADD_EVENT = "mobile:quick-add";

export function UserAvatar({ size = 34 }: { size?: number }) {
  const { user } = useData();
  const name = user?.name ?? user?.email ?? "?";
  if (user?.photoURL)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.photoURL}
        alt=""
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
      />
    );
  return (
    <span
      className="app-title flex items-center justify-center rounded-full bg-accent font-semibold text-accent-fg"
      style={{ width: size, height: size, fontSize: size * 0.44 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** The top of every phone page: its title, its own buttons and your picture. Stays while you scroll. */
export function AppHeader({
  title,
  sub,
  back,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** Shows a back arrow instead of your picture. */
  back?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <header
      className="app-header sticky top-0 z-30 -mx-4 mb-3 px-4 print:hidden"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="flex min-h-15 items-center gap-2 py-2">
        {back && (
          <button className="press -ml-1 flex h-10 w-8 items-center" onClick={back} aria-label={t("Back")}>
            <ChevronLeft size={26} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {sub && <div className="truncate text-xs font-medium text-muted">{sub}</div>}
          <h1 className={`app-title page-title truncate leading-tight font-bold ${back ? "text-xl" : "text-[1.7rem]"}`}>
            {title}
          </h1>
        </div>
        {children}
        {!back && (
          <button
            className="press ml-1 rounded-full"
            data-tour="nav-more"
            onClick={() => window.dispatchEvent(new Event(YOU_EVENT))}
            aria-label={t("Profile, stats and settings")}
          >
            <UserAvatar />
          </button>
        )}
      </div>
      <FestiveLights />
    </header>
  );
}

/** A round button in the header. */
export function HeaderButton({
  label,
  onClick,
  children,
  ...rest
}: { label: string; onClick: () => void; children: React.ReactNode } & Record<`data-${string}`, string>) {
  return (
    <button
      className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-text shadow-[var(--card-shadow)]"
      onClick={onClick}
      aria-label={label}
      {...rest}
    >
      {children}
    </button>
  );
}

const SEG = "press flex min-w-0 flex-1 items-center justify-center rounded-full px-2 py-1.5 text-[13px] font-semibold";
const segClass = (on: boolean) => `${SEG} ${on ? "seg-on text-text shadow-sm" : "text-muted"}`;
const SEG_BOX = "mb-4 flex rounded-full bg-[color-mix(in_srgb,var(--text)_7%,transparent)] p-1";

/** A switch between a few views of one page. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
  className = "",
  ...rest
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
} & Record<`data-${string}`, string>) {
  return (
    <div className={`${SEG_BOX} ${className}`} role="tablist" {...rest}>
      {options.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={value === id}
          className={segClass(value === id)}
          onClick={() => onChange(id)}
        >
          <span className="truncate">{label}</span>
        </button>
      ))}
    </div>
  );
}

/** The same switch, between pages. */
export function SegmentLinks({ options, value }: { options: { href: string; label: string }[]; value: string }) {
  if (options.length < 2) return null;
  return (
    <nav className={SEG_BOX} data-tour="day-tabs">
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          replace
          data-tour={`nav-${o.href}`}
          aria-current={o.href === value ? "page" : undefined}
          className={segClass(o.href === value)}
        >
          <span className="truncate">{o.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** A choice you tap, in a row of them. */
export function Chip({
  on,
  onClick,
  children,
  style,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  /** Its colors while it's picked (default: the accent). */
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`press flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
        on ? "bg-accent text-accent-fg" : "bg-hover text-text"
      }`}
      style={on ? style : undefined}
    >
      {children}
    </button>
  );
}

/** Chips that scroll sideways, up to the edges of the sheet. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4">{children}</div>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-center gap-2 px-1">
      <h2 className="app-title flex-1 text-lg font-semibold">{children}</h2>
      {action}
    </div>
  );
}

/** The name of what a sheet is about, which you can change right there. */
export function SheetTitle({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  return (
    <textarea
      className="field-sizing-content block w-full resize-none bg-transparent text-xl! outline-none"
      rows={1}
      aria-label={label}
      defaultValue={value}
      onBlur={(e) => {
        const v = e.target.value.replace(/\s*\n\s*/g, " ").trim();
        if (v && v !== value) onSave(v);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
    />
  );
}

/** The round tick in front of things you can finish. */
export function Tick({ done, onClick }: { done: boolean; onClick: (el: HTMLElement) => void }) {
  return (
    // The tap area is bigger than the circle.
    <button
      onClick={(e) => onClick(e.currentTarget)}
      className="press -my-2 -ml-2 flex h-11 w-10 shrink-0 items-center justify-center"
      aria-pressed={done}
      aria-label={done ? t("Mark as not done") : t("Mark as done")}
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
          done
            ? "border-[var(--st-ready)] bg-[var(--st-ready)] text-white"
            : "border-[color-mix(in_srgb,var(--text)_25%,transparent)]"
        }`}
      >
        {done && <Check size={14} strokeWidth={3.5} />}
      </span>
    </button>
  );
}

/** A row in a menu-like card: icon, name, a value and an arrow. */
export function MenuRow({
  icon,
  label,
  value,
  onClick,
  screen,
  danger,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  /** The screen of this page it opens. */
  screen?: string;
  danger?: boolean;
}) {
  const inner = (
    <>
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-hover ${danger ? "" : "text-accent"}`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {value && <span className="shrink-0 text-sm text-muted">{value}</span>}
      <ChevronRight size={17} className="shrink-0 text-muted opacity-60" />
    </>
  );
  const cls = `flex min-h-13 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-hover ${danger ? "text-danger" : ""}`;
  return screen ? (
    <ScreenLink id={screen} className={cls}>
      {inner}
    </ScreenLink>
  ) : (
    <button className={cls} onClick={onClick}>
      {inner}
    </button>
  );
}

/** Rows in one card, with a thin line between them. */
export function RowCard({ children, className = "", ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`card divide-y divide-line overflow-hidden ${className}`} {...rest}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------
// Screens on top of a page: opened by a link to #…, so the phone's own back gesture closes them
// ---------------------------------------------------------------------

const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  window.addEventListener("popstate", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
    window.removeEventListener("popstate", cb);
  };
};
/** What's after the # in the address, following links and the back button. */
export const useHash = () =>
  useSyncExternalStore(
    subscribeHash,
    () => decodeURIComponent(window.location.hash.slice(1)),
    () => "",
  );

export function AppScreen({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return createPortal(
    <div ref={ref} className="app-screen" data-app-screen role="dialog" aria-label={label}>
      {children}
    </div>,
    document.body,
  );
}

/** Minutes and hours of the day, refreshed every half minute. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Opens the screen with this id. In the history as a page of its own, so going back closes it. */
export function openScreen(id: string) {
  window.history.pushState(null, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** A link to a screen of this page. */
export function ScreenLink({ id, children, ...rest }: { id: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={`#${id}`}
      onClick={(e) => {
        e.preventDefault();
        openScreen(id);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

/** Closes the screen on top the way the phone's back gesture does. */
export function closeScreen() {
  if (window.history.length > 1) window.history.back();
  else {
    window.history.replaceState(null, "", window.location.pathname);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
}
