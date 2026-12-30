"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Bell, Droplet, Minus } from "lucide-react";
import { remindWater, useNotifyState, wakeAt } from "@/lib/alarm";
import { tagBg, tagFg } from "@/lib/constants";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { dateLocale, t } from "@/lib/i18n";
import { dayISO } from "@/lib/stats";
import { showToast } from "@/lib/toast";
import type { WidgetConfigs } from "@/lib/types";
import { pauseWater, resetWater, resumeWater, takeWaterReminder, useWaterClock, waterDueAt } from "@/lib/water";
import { useTimer } from "../focus/TimerProvider";
import { Field } from "../ui";
import { NotificationStatus, NumberInput } from "./FocusWidgets";

type Water = WidgetConfigs["water"];

/** Settings and glasses. With more than one water widget they all show and change the same thing, like the timer. */
function useWater() {
  const { widgets, update, today } = useData();
  const all = widgets.filter((w) => w.type === "water");
  const cfg = (all[0]?.config ?? {}) as Water;
  const set = (patch: Partial<Water>) => all.forEach((w) => update("widgets", w.id, { config: { ...cfg, ...patch } }));

  const day = today || todayISO();
  const glasses = cfg.log?.[day] ?? 0;
  const goal = cfg.goal ?? 8;
  const setGlasses = (n: number) => {
    const log = { ...cfg.log, [day]: Math.max(0, n) };
    // Keep the saved history small, like the habit tracker.
    const cutoff = dayISO(-120);
    for (const d of Object.keys(log)) if (d < cutoff || !log[d]) delete log[d];
    set({ log });
  };
  const reached = glasses >= goal;
  const every = cfg.every ?? 30;
  return {
    cfg,
    set,
    glasses,
    goal,
    reached,
    size: cfg.size ?? 250,
    every,
    everyMs: every * 60000,
    sound: cfg.sound !== false,
    text: cfg.message?.trim() || t("Time to drink some water 💧"),
    /** Reminders are on, and you don't have enough yet. */
    on: all.length > 0 && cfg.remind !== false && !(reached && cfg.stopAtGoal !== false),
    drink() {
      setGlasses(glasses + 1);
      resetWater();
    },
    undo: () => setGlasses(glasses - 1),
  };
}

/** The timer is counting study time: not paused, and not on a break. */
function useStudying() {
  const { mode, stopwatch, running, state, flow } = useTimer();
  return !flow.away && (mode === "stopwatch" ? stopwatch.running : running && state.phase === "focus");
}

/** Sends the reminders, on every page (mounted once in the app shell). */
export function WaterReminder() {
  const { on, everyMs, sound, text, drink } = useWater();
  const studying = useStudying();
  const clock = useWaterClock();
  const dueAt = on && studying ? waterDueAt(clock, everyMs) : null;

  // The message's button is pressed later: by then you may have had another glass.
  const latest = useRef({ sound, text, drink });
  useEffect(() => {
    latest.current = { sound, text, drink };
  });

  useEffect(() => {
    if (!on) resetWater(true);
    else if (studying) resumeWater();
    else pauseWater(everyMs);
  }, [on, studying, everyMs]);

  useEffect(() => {
    if (dueAt === null) return;
    const check = () =>
      void takeWaterReminder(everyMs, () => {
        const { text, sound } = latest.current;
        remindWater(text, sound);
        showToast(text, { ms: 20000, action: { label: t("I drank"), run: () => latest.current.drink() } });
      });
    const cancel = wakeAt(dueAt, check);
    // For when the computer slept, or this browser has no workers.
    const id = setInterval(check, 10000);
    return () => {
      cancel();
      clearInterval(id);
    };
  }, [dueAt, everyMs]);
  return null;
}

/** 1.25 l, or 750 ml. */
const amount = (ml: number) =>
  ml >= 1000 ? `${(ml / 1000).toLocaleString(dateLocale(), { maximumFractionDigits: 2 })} l` : `${ml} ml`;

/** Where you are with your reminders, in a few words. */
function useWaterStatus() {
  const { cfg, everyMs, on } = useWater();
  const studying = useStudying();
  const clock = useWaterClock();
  const dueAt = studying ? waterDueAt(clock, everyMs) : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (dueAt === null) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [dueAt]);

  const left = Math.max(1, Math.ceil((dueAt === null ? everyMs - clock.acc : dueAt - now) / 60000));
  const due = on && clock.due;
  const status = due
    ? t("Time for a glass!")
    : cfg.remind === false
      ? t("Reminders are off")
      : !on
        ? t("Goal reached, well done!")
        : dueAt !== null
          ? t("Next reminder in {left} min", { left })
          : t("Reminder after {left} min of studying", { left });
  return { due, status };
}

type WaterStyle = NonNullable<Water["style"]>;
const STYLES: { id: WaterStyle; label: string }[] = [
  { id: "glass", label: t("Glass") },
  { id: "bar", label: t("Bar") },
  { id: "drops", label: t("Drops") },
  { id: "wave", label: t("Wave") },
];

export function WaterWidget() {
  const { cfg, on } = useWater();
  const [permission, ask] = useNotifyState();
  return (
    <div className="card flex flex-col justify-center overflow-hidden">
      <WaterFace style={cfg.style ?? "glass"} />
      {on && permission === "default" && (
        <button
          className="flex items-center justify-center gap-1 px-3 pb-2 text-xs text-muted hover:text-text"
          onClick={() => void ask()}
        >
          <Bell size={12} /> {t("Turn on notifications")}
        </button>
      )}
    </div>
  );
}

/** The widget in one of its designs (also the examples in its settings). */
function WaterFace({ style }: { style: WaterStyle }) {
  const { cfg, glasses, goal, reached, size, drink, undo } = useWater();
  const { due, status } = useWaterStatus();
  const level = Math.min(1, glasses / goal);
  const title = cfg.title || t("Water");
  const drunk = t("{v} of {v2}", { v: amount(glasses * size), v2: amount(goal * size) });

  const buttons = (
    <div className="flex shrink-0 items-center gap-0.5">
      {glasses > 0 && (
        <button
          className="icon-btn h-7 w-7"
          onClick={undo}
          title={t("One glass less")}
          aria-label={t("One glass less")}
        >
          <Minus size={13} />
        </button>
      )}
      <button className="btn btn-primary px-2.5 py-1 text-xs" onClick={drink}>
        {t("Drink")}
      </button>
    </div>
  );
  const count = (
    <span className="shrink-0 text-xs text-muted tabular-nums" title={drunk}>
      {glasses}/{goal}
    </span>
  );
  const line = (
    <p
      className={`truncate text-xs ${due || reached ? "font-medium" : "text-muted"}`}
      style={due || reached ? { color: tagFg("blue") } : undefined}
      title={status}
    >
      {status}
    </p>
  );
  const heading = (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline gap-1.5">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        {count}
      </div>
      {line}
    </div>
  );

  if (style === "bar")
    return (
      <div className="flex items-center gap-2.5 px-3 py-2" title={`${title} · ${drunk} · ${status}`}>
        <Droplet
          size={16}
          className={`shrink-0 ${due ? "water-due" : ""}`}
          color={tagFg("blue")}
          fill={tagBg("blue")}
        />
        <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: tagBg("blue") }}>
          <div
            className="h-full rounded-full transition-[width] duration-500"
            style={{ width: `${level * 100}%`, background: tagFg("blue") }}
          />
        </div>
        {count}
        {buttons}
      </div>
    );

  if (style === "drops")
    return (
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          {heading}
          {buttons}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1" aria-hidden>
          {Array.from({ length: Math.max(goal, glasses) }, (_, i) => (
            <Droplet
              key={i}
              size={18}
              strokeWidth={1.75}
              className={due && i === glasses ? "water-due" : ""}
              color={tagFg("blue")}
              fill={i < glasses ? tagFg("blue") : "none"}
              opacity={i < glasses ? 1 : 0.4}
            />
          ))}
        </div>
      </div>
    );

  if (style === "wave")
    return (
      <div className="relative flex-1">
        <Wave level={level} />
        <div className="relative flex h-full items-center gap-2 px-3 py-3">
          {heading}
          {buttons}
        </div>
      </div>
    );

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Glass level={level} due={due} />
      {heading}
      {buttons}
    </div>
  );
}

/** The whole widget as a tank: the water comes in from the left. */
function Wave({ level }: { level: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      <div
        className="absolute inset-y-0 left-0 transition-[width] duration-700"
        style={{ width: `${level * 100}%`, background: tagFg("blue"), opacity: 0.22 }}
      >
        {level > 0 && level < 1 && (
          <svg viewBox="0 0 10 60" preserveAspectRatio="none" className="absolute top-0 left-full h-full w-2.5">
            <path d="M0 0 Q10 7.5 4 15 T4 30 T4 45 T4 60 H0 Z" fill={tagFg("blue")} />
          </svg>
        )}
      </div>
    </div>
  );
}

/** A glass that fills up as you get closer to your goal; it wiggles when it's time to drink. */
function Glass({ level, due }: { level: number; due: boolean }) {
  // Its own id: in focus mode the hidden dashboard can have a glass too.
  const clip = useId();
  const top = 66 - level * 54;
  return (
    <svg width={28} height={37} viewBox="0 0 56 74" className={`shrink-0 ${due ? "water-due" : ""}`} aria-hidden>
      <clipPath id={clip}>
        <path d="M6 5 H50 L44.5 65 Q44 69 40 69 H16 Q12 69 11.5 65 Z" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width={56} height={74} fill={tagBg("blue")} />
        {level > 0 && (
          <path
            d="M-28 0 q7 -5 14 0 t14 0 t14 0 t14 0 t14 0 t14 0 V74 H-28 Z"
            fill={tagFg("blue")}
            opacity={0.75}
            style={{ transform: `translateY(${top}px)`, transition: "transform .6s ease" }}
          />
        )}
      </g>
      <path
        d="M6 5 H50 L44.5 65 Q44 69 40 69 H16 Q12 69 11.5 65 Z"
        fill="none"
        stroke={tagFg("blue")}
        strokeWidth={4}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WaterEditor() {
  const { cfg, set, goal, size, every, sound, text } = useWater();
  const remind = cfg.remind !== false;
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted">{t("Design")}</div>
      <div className="mb-3 grid grid-cols-1 gap-1.5" role="radiogroup" aria-label={t("Design")}>
        {STYLES.map(({ id, label }) => {
          const picked = (cfg.style ?? "glass") === id;
          return (
            <div key={id} className="flex items-center gap-2">
              <button
                type="button"
                role="radio"
                aria-checked={picked}
                onClick={() => set({ style: id })}
                className={`w-16 shrink-0 rounded-md border px-2 py-1 text-left text-xs ${picked ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
              >
                {label}
              </button>
              {/* A live example; clicking it picks it too. */}
              <div
                className={`min-w-0 flex-1 cursor-pointer overflow-hidden rounded-xl border ${picked ? "border-accent" : "border-line"}`}
                onClick={() => set({ style: id })}
              >
                <div inert>
                  <WaterFace style={id} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={t("Water")}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("Glasses per day")}>
          <NumberInput value={goal} min={1} max={30} onChange={(v) => set({ goal: v })} />
        </Field>
        <Field label={t("Size of a glass (ml)")}>
          <NumberInput value={size} min={50} max={2000} onChange={(v) => set({ size: v })} />
        </Field>
      </div>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={remind} onChange={(e) => set({ remind: e.target.checked })} />
        {t("Remind me to drink while I study")}
      </label>
      {remind && (
        <>
          <Field label={t("Remind me after this much studying (minutes)")}>
            <div className="flex gap-1">
              {[15, 30, 45, 60].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => set({ every: n })}
                  aria-pressed={every === n}
                  className={`rounded-md border px-3 py-1 text-sm ${every === n ? "border-accent bg-hover" : "border-line"}`}
                >
                  {n}
                </button>
              ))}
              <NumberInput
                className="input w-20 py-1"
                value={every}
                min={1}
                max={240}
                onChange={(v) => set({ every: v })}
              />
            </div>
          </Field>
          <Field label={t("Text of the reminder")}>
            <input
              className="input"
              maxLength={100}
              placeholder={t("Time to drink some water 💧")}
              value={cfg.message ?? ""}
              onChange={(e) => set({ message: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sound} onChange={(e) => set({ sound: e.target.checked })} />
            {t("Play a soft sound")}
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={cfg.stopAtGoal !== false}
              onChange={(e) => set({ stopAtGoal: e.target.checked })}
            />
            {t("Stop reminding me once I reach my goal")}
          </label>
          <NotificationStatus onTry={() => remindWater(text, sound)} />
          <p className="mt-3 text-xs text-muted">
            {t(
              "Only study time counts: it waits while your timer is paused or on a break, and starts over when you drink. Keep studydough open, in the background is fine.",
            )}
          </p>
        </>
      )}
    </div>
  );
}
