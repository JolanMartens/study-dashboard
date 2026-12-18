"use client";

import { WidgetTitle } from "./WidgetTitle";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO } from "@/lib/dates";
import type { Widget, WidgetConfigs } from "@/lib/types";
import { Field, Popover } from "../ui";
import { useWidgetConfig } from "./FocusWidgets";
import { dateLocale, t, tx } from "@/lib/i18n";

const DAY = 86400000;
type Cfg = WidgetConfigs["countdown"];

/** What the countdown counts to. Older widgets only had useTerm (on = semester, off = custom dates). */
export const countdownTarget = (cfg: Cfg): "term" | "exam" | "custom" =>
  cfg.target ?? (cfg.useTerm === false ? "custom" : "term");

/**
 * Semester countdown, rebuilt from the Countdown embed:
 * weeks + days left, one progress segment per week, start / percent / end below.
 * `end` is the last day of the semester and counts as a full day.
 * Every color can be a fixed color or a theme color (then it changes with the theme).
 */
export function CountdownView({ title, start, end, cfg }: { title?: string; start: string; end: string; cfg: Cfg }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const bg = cfg.bg ?? "#3b82f6";
  const color = cfg.color ?? "#ffffff";
  const START = parseISO(start).getTime();
  const END = parseISO(end).getTime() + DAY; // start of the day after the last day
  const total = Math.max(END - START, DAY);
  const elapsed = Math.min(Math.max(now - START, 0), total);
  const pct = (elapsed / total) * 100;
  const daysLeft = Math.floor(Math.max(END - now, 0) / DAY);
  const weeks = Math.floor(daysLeft / 7);
  const days = daysLeft % 7;
  const totalDays = total / DAY;
  const nWeeks = Math.ceil(totalDays / 7);
  const elapsedDays = elapsed / DAY;

  const fmt = (t: number) => new Date(t).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
  const muted = cfg.label ?? `color-mix(in srgb, ${color} 75%, transparent)`;
  const track = cfg.track ?? `color-mix(in srgb, ${cfg.bar ?? color} 28%, transparent)`;
  const bar = cfg.bar ?? color;
  const background = cfg.bg2 ? `linear-gradient(135deg, ${bg}, ${cfg.bg2})` : bg;

  return (
    <div
      className="rounded-xl px-4 py-5 text-center"
      style={{ background, color, border: cfg.border ? "1px solid var(--line)" : undefined }}
    >
      {title && (
        <div className="mb-2 text-[13px] uppercase tracking-[.08em]" style={{ color: muted }}>
          {title}
        </div>
      )}
      <div className="flex items-end justify-center gap-7">
        <div className="flex items-end gap-1.5">
          <div className="text-[64px] font-bold leading-none tabular-nums">{String(weeks).padStart(2, "0")}</div>
          <div className="pb-1.5 text-[13px] leading-none" style={{ color: muted }}>
            {t("weeks")}
          </div>
        </div>
        <div className="flex items-end gap-1.5">
          <div className="text-[64px] font-bold leading-none tabular-nums">{String(days).padStart(2, "0")}</div>
          <div className="pb-1.5 text-[13px] leading-none" style={{ color: muted }}>
            {t("days")}
          </div>
        </div>
      </div>
      {cfg.barStyle === "solid" ? (
        <div className="mt-[18px] h-3 overflow-hidden rounded-full" style={{ background: track }}>
          <div
            className="h-full rounded-full transition-[width] duration-500"
            style={{ width: `${pct}%`, background: bar }}
          />
        </div>
      ) : (
        <div className="mt-[18px] flex gap-1">
          {Array.from({ length: nWeeks }, (_, i) => {
            const len = Math.min(7, totalDays - i * 7);
            const w = Math.min(Math.max((elapsedDays - i * 7) / len, 0), 1) * 100;
            return (
              <div key={i} className="h-3 flex-1 overflow-hidden rounded-full" style={{ background: track }}>
                <div className="h-full transition-[width] duration-500" style={{ width: `${w}%`, background: bar }} />
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-2 flex justify-between text-[13px] tabular-nums" style={{ color: muted }}>
        <span>{fmt(START)}</span>
        <span>{Math.round(pct)}%</span>
        <span>{fmt(END - DAY)}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------

/** Theme colors: stored as CSS variables, so they change with the theme. */
const THEME_COLORS: { label: string; value: string }[] = [
  { label: t("Accent"), value: "var(--accent)" },
  { label: t("Accent text"), value: "var(--accent-fg)" },
  { label: t("Card"), value: "var(--surface)" },
  { label: t("Page"), value: "var(--bg)" },
  { label: t("Soft"), value: "var(--hover)" },
  { label: t("Line"), value: "var(--line)" },
  { label: t("Text"), value: "var(--text)" },
  { label: t("Muted text"), value: "var(--muted)" },
  { label: t("Red"), value: "var(--st-todo)" },
  { label: t("Blue"), value: "var(--st-active)" },
  { label: t("Green"), value: "var(--st-ready)" },
  { label: t("Gold"), value: "var(--st-mastered)" },
];

/** Ready-made looks. The "Theme" ones follow whatever theme you pick. */
const PRESETS: { name: string; theme?: boolean; cfg: Partial<Cfg> }[] = [
  { name: t("Theme accent"), theme: true, cfg: { bg: "var(--accent)", color: "var(--accent-fg)" } },
  {
    name: t("Theme card"),
    theme: true,
    cfg: {
      bg: "var(--surface)",
      color: "var(--text)",
      label: "var(--muted)",
      bar: "var(--accent)",
      track: "var(--hover)",
      border: true,
    },
  },
  {
    name: t("Theme soft"),
    theme: true,
    cfg: {
      bg: "color-mix(in srgb, var(--accent) 12%, var(--surface))",
      color: "var(--accent)",
      label: "var(--muted)",
      bar: "var(--accent)",
    },
  },
  {
    name: t("Theme gradient"),
    theme: true,
    cfg: { bg: "var(--accent)", bg2: "color-mix(in srgb, var(--accent) 55%, #000)", color: "var(--accent-fg)" },
  },
  { name: t("Blue"), cfg: { bg: "#3b82f6", color: "#ffffff" } },
  { name: t("White"), cfg: { bg: "#ffffff", color: "#111827", border: true } },
  { name: t("Dark"), cfg: { bg: "#1e293b", color: "#ffffff" } },
  { name: t("Green"), cfg: { bg: "#16a34a", color: "#ffffff" } },
  { name: t("Night"), cfg: { bg: "#0f172a", color: "#38bdf8" } },
  { name: t("Bordeaux"), cfg: { bg: "#6d1a36", bg2: "#3b0d1d", color: "#f8e9ec", bar: "#f2b8c6" } },
  { name: t("Sunset"), cfg: { bg: "#f97316", bg2: "#db2777", color: "#ffffff" } },
];
const CLEAR: Partial<Cfg> = {
  bg: undefined,
  bg2: undefined,
  color: undefined,
  label: undefined,
  bar: undefined,
  track: undefined,
  border: false,
};

/** One color setting: a theme color, your own color, or automatic. */
function ColorSetting({
  label,
  value,
  fallback,
  autoText,
  onChange,
}: {
  label: string;
  value: string | undefined;
  fallback: string;
  autoText?: string;
  onChange: (v: string | undefined) => void;
}) {
  const theme = THEME_COLORS.find((t) => t.value === value);
  const isHex = !!value && /^#[0-9a-f]{6}$/i.test(value);
  const desc = !value
    ? (autoText ?? t("Automatic"))
    : theme
      ? t("Theme: {label}", { label: theme.label })
      : isHex
        ? value
        : t("Custom");
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="w-28 shrink-0 text-sm">{label}</span>
      <Popover
        width={248}
        trigger={({ toggle }) => (
          <button
            type="button"
            onClick={toggle}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-line px-2 py-1 text-left text-sm hover:bg-hover"
          >
            <span className="h-4 w-4 shrink-0 rounded border border-line" style={{ background: value ?? fallback }} />
            <span className="truncate text-muted">{desc}</span>
          </button>
        )}
      >
        {(close) => (
          <div className="p-2">
            <div className="mb-1 text-xs font-medium text-muted">{t("Theme colors (change with the theme)")}</div>
            <div className="mb-2 grid grid-cols-6 gap-1">
              {THEME_COLORS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  title={t.label}
                  onClick={() => {
                    onChange(t.value);
                    close();
                  }}
                  className={`flex h-8 items-center justify-center rounded-md border ${value === t.value ? "border-accent" : "border-line"}`}
                  style={{ background: t.value }}
                >
                  {value === t.value && <Check size={12} style={{ color: "var(--muted)" }} />}
                </button>
              ))}
            </div>
            <label className="mb-2 flex items-center gap-2 text-sm">
              <input
                type="color"
                className="h-8 w-10"
                value={isHex ? value : "#3b82f6"}
                onChange={(e) => onChange(e.target.value)}
              />
              {t("Your own color")}
            </label>
            {autoText && (
              <button
                type="button"
                className="w-full rounded-md px-2 py-1 text-left text-sm hover:bg-hover"
                onClick={() => {
                  onChange(undefined);
                  close();
                }}
              >
                {autoText}
              </button>
            )}
          </div>
        )}
      </Popover>
    </div>
  );
}

export function CountdownEditor({ widget }: { widget: Widget }) {
  const { activeTerm, exams, courses, today } = useData();
  const [cfg, set] = useWidgetConfig<"countdown">(widget);
  const target = countdownTarget(cfg);
  const upcoming = exams.filter((e) => e.date >= today);
  const preview = (() => {
    const s = new Date();
    s.setDate(s.getDate() - 40);
    const e = new Date();
    e.setDate(e.getDate() + 30);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    return { start: iso(s), end: iso(e) };
  })();
  return (
    <div>
      <WidgetTitle widget={widget} label={t("Small title above the numbers (optional)")} />
      <div className="mb-3">
        <span className="mb-1 block text-xs font-medium text-muted">{t("Count down to")}</span>
        <label className="mb-1 flex items-center gap-2 text-sm">
          <input type="radio" checked={target === "term"} onChange={() => set({ target: "term", useTerm: true })} />
          {t("The end of the selected semester ({v}). Set its dates on the Courses page.", {
            v: activeTerm?.name ?? "none",
          })}
        </label>
        <label className="mb-1 flex items-center gap-2 text-sm">
          <input type="radio" checked={target === "exam"} onChange={() => set({ target: "exam", useTerm: true })} />
          {t("An exam")}
        </label>
        {target === "exam" && (
          <div className="mb-2 ml-6">
            <select
              className="input py-1 text-sm"
              value={cfg.examId ?? ""}
              onChange={(e) => set({ examId: e.target.value || null })}
            >
              <option value="">{t("Always the next exam")}</option>
              {upcoming.map((e) => (
                <option key={e.id} value={e.id}>
                  {(e.title || courses.find((c) => c.id === e.course_id)?.name || t("Exam")) +
                    " · " +
                    new Date(e.date + "T12:00").toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-muted">
              {tx("The exam's name shows as the title unless you type your own.{v}", {
                v: !upcoming.length && t(" You have no upcoming exams yet: add them on the Exams tab."),
              })}
            </p>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            checked={target === "custom"}
            onChange={() => set({ target: "custom", useTerm: false })}
          />
          {t("Custom dates")}
        </label>
        {target === "custom" && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label={t("First day")}>
              <input
                type="date"
                className="input"
                value={cfg.start ?? ""}
                onChange={(e) => set({ start: e.target.value })}
              />
            </Field>
            <Field label={t("Last day")}>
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

      <span className="mb-1 block text-xs font-medium text-muted">{t("Quick styles")}</span>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className="rounded-md px-2.5 py-1 text-xs"
            style={{
              background: p.cfg.bg2 ? `linear-gradient(135deg, ${p.cfg.bg}, ${p.cfg.bg2})` : p.cfg.bg,
              color: p.cfg.color,
              border: "1px solid var(--line)",
            }}
            onClick={() => set({ ...CLEAR, ...p.cfg })}
            title={p.theme ? t("Follows your theme's colors") : undefined}
          >
            {p.name}
          </button>
        ))}
      </div>

      <span className="mb-1 block text-xs font-medium text-muted">{t("Each color")}</span>
      <div className="mb-3">
        <ColorSetting
          label={t("Background")}
          value={cfg.bg}
          fallback="#3b82f6"
          onChange={(v) => set({ bg: v ?? "#3b82f6" })}
        />
        <ColorSetting
          label={t("Gradient to")}
          value={cfg.bg2}
          fallback="transparent"
          autoText={t("No gradient")}
          onChange={(v) => set({ bg2: v })}
        />
        <ColorSetting
          label={t("Numbers")}
          value={cfg.color}
          fallback="#ffffff"
          onChange={(v) => set({ color: v ?? "#ffffff" })}
        />
        <ColorSetting
          label={t("Small text")}
          value={cfg.label}
          fallback={`color-mix(in srgb, ${cfg.color ?? "#fff"} 75%, transparent)`}
          autoText={t("Automatic (faded numbers color)")}
          onChange={(v) => set({ label: v })}
        />
        <ColorSetting
          label={t("Progress bar")}
          value={cfg.bar}
          fallback={cfg.color ?? "#ffffff"}
          autoText={t("Automatic (numbers color)")}
          onChange={(v) => set({ bar: v })}
        />
        <ColorSetting
          label={t("Bar background")}
          value={cfg.track}
          fallback={`color-mix(in srgb, ${cfg.bar ?? cfg.color ?? "#fff"} 28%, transparent)`}
          autoText={t("Automatic (faded bar color)")}
          onChange={(v) => set({ track: v })}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-1">
          {t("Bar:")}
          {(["weeks", "solid"] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => set({ barStyle: b })}
              className={`rounded-md border px-2 py-0.5 ${(cfg.barStyle ?? "weeks") === b ? "border-accent bg-hover" : "border-line"}`}
            >
              {b === "weeks" ? t("One block per week") : t("One bar")}
            </button>
          ))}
        </span>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={!!cfg.border} onChange={(e) => set({ border: e.target.checked })} />
          {t("Border")}
        </label>
      </div>

      <span className="mb-1 block text-xs font-medium text-muted">{t("Preview")}</span>
      <CountdownView title={cfg.title} start={preview.start} end={preview.end} cfg={cfg} />
    </div>
  );
}
