"use client";

import { WidgetTitle } from "./WidgetTitle";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, LocateFixed, Search, Shuffle, Trash2 } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { shrinkImage } from "@/lib/image";
import { PRIORITIES, PRIORITY_RANK, tagFg } from "@/lib/constants";
import { dayISO } from "@/lib/stats";
import { isFocusZone, type Widget, type WidgetConfigs } from "@/lib/types";
import { Field } from "../ui";
import { useWidgetConfig } from "./FocusWidgets";
import { SpotifyAccountWidget } from "./SpotifyAccount";
import { useSpotifyAllowed } from "@/lib/spotify";
import { ThemedSpotify, useVideoSlot, type PlayerKind, type ThemedSpotifyStyle } from "./VideoHost";
import { dateLocale, t } from "@/lib/i18n";

// =====================================================================
// Quick notes: a scratchpad that saves itself
// =====================================================================

export function NotesWidget({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"notes">(widget);
  const [text, setText] = useState(cfg.text ?? "");
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onChange = (v: string) => {
    setText(v);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      set({ text: v });
      setSaved(true);
    }, 800);
  };

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center">
        <h3 className="text-sm font-semibold">{cfg.title || t("Quick notes")}</h3>
        <span className="ml-auto text-[11px] text-muted">{saved ? t("Saved") : t("Saving…")}</span>
      </div>
      <textarea
        className="min-h-[120px] w-full resize-y bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted"
        placeholder={t("Jot something down: a question for the prof, a formula, a reminder…")}
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// =====================================================================
// Quote or study tip
// =====================================================================

const QUOTES = [
  t("The secret of getting ahead is getting started. (Mark Twain)"),
  t("It always seems impossible until it's done. (Nelson Mandela)"),
  t("Small steps every day add up to big results."),
  t("You don't have to be great to start, but you have to start to be great. (Zig Ziglar)"),
  t("Discipline is choosing between what you want now and what you want most."),
  t("Success is the sum of small efforts, repeated day in and day out. (Robert Collier)"),
  t("The expert in anything was once a beginner."),
  t("Don't watch the clock; do what it does. Keep going. (Sam Levenson)"),
  t("Learning never exhausts the mind. (Leonardo da Vinci)"),
  t("Push yourself, because no one else is going to do it for you."),
  t("A little progress each day adds up to big results."),
  t("Your future self will thank you for studying today."),
  t("Done is better than perfect."),
  t("Focus on progress, not perfection."),
  t("The best time to start was yesterday. The next best time is now."),
  t("Motivation gets you going; habit keeps you going."),
  t("Hard work beats talent when talent doesn't work hard. (Tim Notke)"),
  t("Every chapter you master is one less to worry about."),
  t("Exams don't test what you know. They test what you practised."),
  t("Believe you can and you're halfway there. (Theodore Roosevelt)"),
];
const TIPS = [
  t("Explain the chapter out loud as if teaching a friend. Gaps show up fast."),
  t("Test yourself before re-reading. Active recall beats highlighting."),
  t("Spread your reviews out: day 1, day 3, day 7, day 14."),
  t("Start with the hardest chapter while your brain is fresh."),
  t("Put your phone in another room during focus sessions."),
  t("Make one summary page per chapter. If it doesn't fit, you don't get it yet."),
  t("Old exams are gold. Do them under real time pressure."),
  t("Switch subjects every couple of sessions to stay sharp."),
  t("Sleep is when memories stick. Don't trade it for one more hour."),
  t("Write down what you'll study before you start. It kills procrastination."),
  t("Stuck for 15 minutes? Mark it, move on, ask someone later."),
  t("Drink water and take a short walk during breaks."),
  t("Turn chapter titles into questions and answer them without notes."),
  t("Mix problem types when practising so you learn to pick the right method."),
  t("Review your notes for 5 minutes right after class."),
  t("Celebrate finished chapters. Rewards build habits."),
];

function dailyIndex(len: number, salt = 0) {
  const d = todayISO();
  let h = salt;
  for (const ch of d) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % len;
}

export function QuoteWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["quote"];
  const kind = cfg.kind ?? "both";
  const list = useMemo(() => {
    const base = kind === "quotes" ? QUOTES : kind === "tips" ? TIPS : [...QUOTES, ...TIPS];
    return [...base, ...(cfg.custom ?? [])];
  }, [kind, cfg.custom]);
  const [i, setI] = useState(() => dailyIndex(list.length));
  const text = list[i % list.length] ?? "";
  const isTip = TIPS.includes(text);
  const m = text.match(/^(.*)\s\(([^)]+)\)$/);

  return (
    <div className="card p-4">
      <div className="mb-1 flex items-center">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">
          {isTip ? t("💡 Study tip") : t("✨ Quote of the day")}
        </span>
        <button
          className="icon-btn ml-auto"
          title={t("Another one")}
          onClick={() => setI((x) => (x + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length)}
        >
          <Shuffle size={14} />
        </button>
      </div>
      <p className="text-[15px] leading-snug">{m ? m[1] : text}</p>
      {m && <p className="mt-1 text-xs text-muted">— {m[2]}</p>}
    </div>
  );
}

export function QuoteEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"quote">(widget);
  return (
    <div>
      <Field label={t("Show")}>
        <div className="flex gap-1">
          {(["both", "quotes", "tips"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => set({ kind: k })}
              className={`rounded-md border px-3 py-1 text-sm capitalize ${(cfg.kind ?? "both") === k ? "border-accent bg-hover font-medium" : "border-line"}`}
            >
              {k === "both" ? t("Quotes and tips") : t(k)}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("Your own (one per line, optional)")}>
        <textarea
          className="input min-h-[90px] text-sm"
          defaultValue={(cfg.custom ?? []).join("\n")}
          onBlur={(e) =>
            set({
              custom: e.target.value
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean),
            })
          }
        />
      </Field>
    </div>
  );
}

// =====================================================================
// Timeline: upcoming due dates as dots, colored by priority
// =====================================================================

export function TimelineWidget({ widget }: { widget: Widget }) {
  const { tasks, exams, courses } = useData();
  const cfg = widget.config as WidgetConfigs["timeline"];
  const n = cfg.days ?? 14;
  const days = Array.from({ length: n }, (_, i) => dayISO(i));
  const showExams = cfg.showExams !== false;
  const examName = (e: (typeof exams)[number]) =>
    e.title || courses.find((c) => c.id === e.course_id)?.name || t("Exam");
  const open = tasks.filter((t) => t.due_date && (cfg.includeDone || t.status !== "done"));
  const overdue = open.filter((t) => t.due_date! < days[0] && t.status !== "done");
  const [hover, setHover] = useState<string | null>(null);

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center">
        <h3 className="text-sm font-semibold">{cfg.title || t("Coming up")}</h3>
        {overdue.length > 0 && (
          <span className="ml-auto text-xs font-medium" style={{ color: "var(--st-todo-fg)" }}>
            {t("{length} overdue", { length: overdue.length })}
          </span>
        )}
      </div>
      <div className="relative">
        <div className="absolute left-0 right-0 top-[7px] h-px bg-line" />
        <div className="relative flex justify-between">
          {days.map((d, i) => {
            const list = open
              .filter((t) => t.due_date === d)
              .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
            const date = parseISO(d);
            const isMonday = date.getDay() === 1;
            const dayExams = showExams ? exams.filter((e) => e.date === d) : [];
            return (
              <div
                key={d}
                className="relative flex flex-1 cursor-default flex-col items-center"
                onMouseEnter={() => setHover(d)}
                onMouseLeave={() => setHover(null)}
              >
                <div className="flex h-4 flex-col items-center justify-center">
                  {dayExams.length > 0 ? (
                    // An exam: a red diamond, bigger than a task dot, so it stands out on the line.
                    <span
                      className="h-3 w-3 rotate-45 rounded-[2px] ring-2 ring-[var(--surface)]"
                      style={{ background: "var(--st-todo)" }}
                    />
                  ) : list.length === 0 ? (
                    <span className={`h-1.5 w-1.5 rounded-full ${i === 0 ? "bg-accent" : "bg-line"}`} />
                  ) : (
                    <div className="flex -space-x-1">
                      {list.slice(0, 3).map((t) => {
                        const p = PRIORITIES.find((x) => x.id === t.priority)!;
                        return (
                          <span
                            key={t.id}
                            className="h-3 w-3 rounded-full ring-2 ring-[var(--surface)]"
                            style={{
                              background: tagFg(p.color === "gray" ? "gray" : p.color),
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
                <span
                  className={`mt-1 text-[10px] ${i === 0 ? "font-bold text-text" : isMonday ? "text-text" : "text-muted"}`}
                >
                  {i === 0 ? t("Today") : date.getDate()}
                </span>
                {hover === d && (list.length > 0 || dayExams.length > 0) && (
                  <div
                    className={`pointer-events-none absolute top-full z-20 mt-1 w-48 rounded-md border border-line bg-surface p-2 text-xs shadow-lg ${
                      i > n / 2 ? "right-0" : "left-0"
                    }`}
                  >
                    <div className="mb-1 font-medium">
                      {date.toLocaleDateString(dateLocale(), {
                        weekday: "long",
                        day: "numeric",
                        month: "short",
                      })}
                    </div>
                    {dayExams.map((e) => (
                      <div key={e.id} className="flex items-center gap-1.5 py-0.5 font-medium">
                        <span
                          className="h-2 w-2 shrink-0 rotate-45 rounded-[1px]"
                          style={{ background: "var(--st-todo)" }}
                        />
                        <span className="truncate">
                          {t("Exam: {examName}{v}", { examName: examName(e), v: e.time && ` · ${e.time}` })}
                        </span>
                      </div>
                    ))}
                    {list.map((t) => {
                      const p = PRIORITIES.find((x) => x.id === t.priority)!;
                      return (
                        <div key={t.id} className="flex items-center gap-1.5 py-0.5">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tagFg(p.color) }} />
                          <span className={`truncate ${t.status === "done" ? "line-through opacity-60" : ""}`}>
                            {t.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function TimelineEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"timeline">(widget);
  return (
    <div>
      <WidgetTitle widget={widget} label={t("Title")} />
      <Field label={t("Days to show")}>
        <div className="flex gap-1">
          {[7, 10, 14, 21].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => set({ days: d })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.days ?? 14) === d ? "border-accent bg-hover font-medium" : "border-line"}`}
            >
              {d}
            </button>
          ))}
        </div>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.includeDone} onChange={(e) => set({ includeDone: e.target.checked })} />
        {t("Also show finished tasks")}
      </label>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={cfg.showExams !== false}
          onChange={(e) => set({ showExams: e.target.checked })}
        />
        {t("Show exams (red diamonds)")}
      </label>
    </div>
  );
}

// =====================================================================
// Slideshow: up to 5 pictures that rotate
// =====================================================================

const MAX_SLIDES = 5;

export function SlideshowWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const { images } = useData();
  const cfg = widget.config as WidgetConfigs["slideshow"];
  const slides = (cfg.imageIds ?? []).map((id) => images.find((i) => i.id === id)).filter(Boolean);
  const [i, setI] = useState(0);
  const seconds = cfg.seconds ?? 6;

  useEffect(() => {
    if (slides.length < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % slides.length), seconds * 1000);
    return () => clearInterval(id);
  }, [slides.length, seconds]);

  if (!slides.length) {
    return (
      <button onClick={onEdit} className="card flex h-40 w-full items-center justify-center gap-2 text-sm text-muted">
        <ImagePlus size={16} /> {t("Add up to {MAX_SLIDES} photos", { MAX_SLIDES: MAX_SLIDES })}
      </button>
    );
  }
  const current = i % slides.length;
  return (
    <div className="group/slides relative aspect-[4/3] overflow-hidden rounded-xl">
      {slides.map((img, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={img!.id}
          src={img!.dataUrl}
          alt=""
          className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${cfg.fit === "contain" ? "object-contain" : "object-cover"}`}
          style={{ opacity: k === current ? 1 : 0 }}
        />
      ))}
      {slides.length > 1 && (
        <>
          <button
            className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/30 p-1 text-white opacity-0 group-hover/slides:opacity-100"
            onClick={() => setI((x) => (x - 1 + slides.length) % slides.length)}
            aria-label={t("Previous photo")}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/30 p-1 text-white opacity-0 group-hover/slides:opacity-100"
            onClick={() => setI((x) => (x + 1) % slides.length)}
            aria-label={t("Next photo")}
          >
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
            {slides.map((_, k) => (
              <span
                key={k}
                className={`h-1.5 rounded-full bg-white transition-all ${k === current ? "w-4" : "w-1.5 opacity-60"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function SlideshowEditor({ widget }: { widget: Widget }) {
  const { images, insert, remove } = useData();
  const [cfg, set] = useWidgetConfig<"slideshow">(widget);
  const ids = cfg.imageIds ?? [];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const add = async (files: FileList) => {
    setBusy(true);
    setErr(null);
    const next = [...ids];
    try {
      for (const f of Array.from(files).slice(0, MAX_SLIDES - ids.length)) {
        const img = insert("images", { dataUrl: await shrinkImage(f, 900) });
        next.push(img.id);
      }
      set({ imageIds: next });
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("Could not read that image."));
    }
    setBusy(false);
  };
  const drop = (id: string) => {
    set({ imageIds: ids.filter((x) => x !== id) });
    remove("images", id, { silent: true });
  };

  return (
    <div>
      <div className="mb-3 grid grid-cols-5 gap-2">
        {ids.map((id) => {
          const img = images.find((i) => i.id === id);
          return (
            <div key={id} className="group/thumb relative aspect-square overflow-hidden rounded-md border border-line">
              {img && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img.dataUrl} alt="" className="h-full w-full object-cover" />
              )}
              <button
                className="absolute right-0.5 top-0.5 rounded bg-black/50 p-0.5 text-white opacity-0 group-hover/thumb:opacity-100"
                onClick={() => drop(id)}
                aria-label={t("Remove photo")}
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
        {ids.length < MAX_SLIDES && (
          <label className="flex aspect-square cursor-pointer items-center justify-center rounded-md border border-dashed border-line text-muted hover:bg-hover">
            <ImagePlus size={18} />
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={busy}
              onChange={(e) => e.target.files && add(e.target.files)}
            />
          </label>
        )}
      </div>
      {busy && <p className="mb-2 text-sm text-muted">{t("Preparing photos…")}</p>}
      {err && <p className="mb-2 text-sm text-danger">{err}</p>}
      <Field label={t("Seconds per photo")}>
        <input
          type="number"
          min={2}
          max={120}
          className="input"
          value={cfg.seconds ?? 6}
          onChange={(e) => set({ seconds: Math.max(2, Number(e.target.value) || 6) })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={cfg.fit === "contain"}
          onChange={(e) => set({ fit: e.target.checked ? "contain" : "cover" })}
        />
        {t("Show whole photo (don't crop)")}
      </label>
    </div>
  );
}

// =====================================================================
// Clock
// =====================================================================

export function ClockWidget({ widget }: { widget: Widget }) {
  const cfg = widget.config as WidgetConfigs["clock"];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const time = now.toLocaleTimeString(cfg.hour12 ? "en-US" : dateLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    second: cfg.seconds ? "2-digit" : undefined,
    hour12: !!cfg.hour12,
  });
  return (
    <div className="card p-4 text-center">
      <div className="text-5xl font-bold tabular-nums tracking-tight">{time}</div>
      {cfg.showDate !== false && (
        <div className="mt-1 text-sm text-muted">
          {now.toLocaleDateString(dateLocale(), {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </div>
      )}
    </div>
  );
}

export function ClockEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"clock">(widget);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!cfg.hour12} onChange={(e) => set({ hour12: e.target.checked })} />
        {t("12-hour clock (AM/PM)")}
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!cfg.seconds} onChange={(e) => set({ seconds: e.target.checked })} />
        {t("Show seconds")}
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={cfg.showDate !== false} onChange={(e) => set({ showDate: e.target.checked })} />
        {t("Show the date")}
      </label>
    </div>
  );
}

// =====================================================================
// Weather (Open-Meteo: free, no account or key needed)
// =====================================================================

const WEATHER: Record<number, [string, string]> = {
  0: ["☀️", t("Clear")],
  1: ["🌤️", t("Mostly clear")],
  2: ["⛅", t("Partly cloudy")],
  3: ["☁️", t("Cloudy")],
  45: ["🌫️", t("Fog")],
  48: ["🌫️", t("Fog")],
  51: ["🌦️", t("Light drizzle")],
  53: ["🌦️", t("Drizzle")],
  55: ["🌧️", t("Heavy drizzle")],
  56: ["🌧️", t("Freezing drizzle")],
  57: ["🌧️", t("Freezing drizzle")],
  61: ["🌦️", t("Light rain")],
  63: ["🌧️", t("Rain")],
  65: ["🌧️", t("Heavy rain")],
  66: ["🌧️", t("Freezing rain")],
  67: ["🌧️", t("Freezing rain")],
  71: ["🌨️", t("Light snow")],
  73: ["🌨️", t("Snow")],
  75: ["❄️", t("Heavy snow")],
  77: ["🌨️", t("Snow grains")],
  80: ["🌦️", t("Showers")],
  81: ["🌧️", t("Showers")],
  82: ["⛈️", t("Heavy showers")],
  85: ["🌨️", t("Snow showers")],
  86: ["❄️", t("Snow showers")],
  95: ["⛈️", t("Thunderstorm")],
  96: ["⛈️", t("Thunderstorm")],
  99: ["⛈️", t("Thunderstorm")],
};
const wx = (code: number) => WEATHER[code] ?? ["🌡️", "—"];

interface Forecast {
  current: {
    temperature_2m: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
  };
}

export function WeatherWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["weather"];
  const [data, setData] = useState<Forecast | null>(null);
  const [failed, setFailed] = useState(false);
  const unit = cfg.unit ?? "c";

  useEffect(() => {
    if (cfg.lat === undefined || cfg.lon === undefined) return;
    let alive = true;
    // Kept for 20 minutes in this tab, so switching pages shows the weather at once instead of asking again.
    const key = `weather:${cfg.lat},${cfg.lon},${unit}`;
    const cached = (() => {
      try {
        const c = JSON.parse(sessionStorage.getItem(key) ?? "null") as { at: number; data: Forecast } | null;
        return c && Date.now() - c.at < 20 * 60 * 1000 ? c : null;
      } catch {
        return null;
      }
    })();
    const load = () => {
      const u = new URL("https://api.open-meteo.com/v1/forecast");
      u.searchParams.set("latitude", String(cfg.lat));
      u.searchParams.set("longitude", String(cfg.lon));
      u.searchParams.set("current", "temperature_2m,weather_code,wind_speed_10m");
      u.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
      u.searchParams.set("timezone", "auto");
      u.searchParams.set("forecast_days", "4");
      if (unit === "f") u.searchParams.set("temperature_unit", "fahrenheit");
      fetch(u)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j) => {
          try {
            sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data: j }));
          } catch {
            /* storage full: just don't cache */
          }
          if (!alive) return;
          setData(j);
          setFailed(false);
        })
        .catch(() => alive && setFailed(true));
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (cached) {
      // Shown right away (after this effect), and refreshed when the 20 minutes are up.
      timers.push(
        setTimeout(() => {
          if (!alive) return;
          setData(cached.data);
          setFailed(false);
        }, 0),
        setTimeout(load, Math.max(0, 20 * 60 * 1000 - (Date.now() - cached.at))),
      );
    } else load();
    const id = setInterval(load, 30 * 60 * 1000);
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      clearInterval(id);
    };
  }, [cfg.lat, cfg.lon, unit]);

  if (cfg.lat === undefined) {
    return (
      <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
        {t("🌤️ Pick a city for the weather")}
      </button>
    );
  }
  if (!data) {
    return (
      <div className="card p-5 text-center text-sm text-muted">
        {failed ? t("Couldn't load the weather right now.") : t("Loading weather…")}
      </div>
    );
  }
  const [emoji, label] = wx(data.current.weather_code);
  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <span className="text-4xl">{emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="text-3xl font-bold tabular-nums">
            {Math.round(data.current.temperature_2m)}°{unit.toUpperCase()}
          </div>
          <div className="truncate text-xs text-muted">
            {label} · {cfg.place}
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-xs">
        {data.daily.time.slice(1, 4).map((d, i) => (
          <div key={d}>
            <div className="text-muted">{parseISO(d).toLocaleDateString(dateLocale(), { weekday: "short" })}</div>
            <div className="text-lg">{wx(data.daily.weather_code[i + 1])[0]}</div>
            <div className="tabular-nums">
              {Math.round(data.daily.temperature_2m_max[i + 1])}°{" "}
              <span className="text-muted">{Math.round(data.daily.temperature_2m_min[i + 1])}°</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeatherEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"weather">(widget);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<
    {
      name: string;
      country: string;
      admin1?: string;
      latitude: number;
      longitude: number;
    }[]
  >([]);
  const [msg, setMsg] = useState<string | null>(null);

  const search = async () => {
    if (!q.trim()) return;
    setMsg(t("Searching…"));
    try {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(q.trim())}`,
      );
      const j = await r.json();
      setResults(j.results ?? []);
      setMsg(j.results?.length ? null : t("No places found."));
    } catch {
      setMsg(t("Search failed. Check your connection."));
    }
  };

  const useLocation = () => {
    if (!navigator.geolocation) return setMsg(t("Your browser can't share its location."));
    setMsg(t("Asking for your location…"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set({
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          place: t("My location"),
        });
        setMsg(t("Saved."));
      },
      () => setMsg(t("Location was blocked. Search for your city instead.")),
    );
  };

  return (
    <div>
      {cfg.place && (
        <p className="mb-3 text-sm">
          {t("Now showing:")} <strong>{cfg.place}</strong>
        </p>
      )}
      <Field label={t("City")}>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder={t("e.g. Leuven")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()}
          />
          <button className="btn" onClick={search}>
            <Search size={14} />
          </button>
        </div>
      </Field>
      {results.map((r) => (
        <button
          key={`${r.latitude},${r.longitude}`}
          className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
          onClick={() => {
            set({ lat: r.latitude, lon: r.longitude, place: r.name });
            setResults([]);
            setMsg(t("Saved."));
          }}
        >
          {r.name} <span className="text-muted">· {[r.admin1, r.country].filter(Boolean).join(", ")}</span>
        </button>
      ))}
      <button className="btn mt-2 text-sm" onClick={useLocation}>
        <LocateFixed size={14} /> {t("Use my location")}
      </button>
      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
      <Field label={t("Unit")}>
        <div className="mt-1 flex gap-1">
          {(["c", "f"] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => set({ unit: u })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.unit ?? "c") === u ? "border-accent bg-hover font-medium" : "border-line"}`}
            >
              °{u.toUpperCase()}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

// =====================================================================
// Embed: show another website inside a widget
// =====================================================================

export function EmbedWidget({ widget, onEdit, liveH }: { widget: Widget; onEdit: () => void; liveH?: number }) {
  const cfg = widget.config as WidgetConfigs["embed"];
  // Height: while dragging the corner, then what you dragged or typed (older widgets kept it in config).
  const height = liveH ?? widget.h ?? cfg.height;
  if (!cfg.url) {
    return (
      <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
        {t("🔗 Paste a link to embed (Spotify, Google Calendar, YouTube…)")}
      </button>
    );
  }
  const src = toEmbedUrl(cfg.url);
  const youtube = isYoutubeEmbed(src);
  const spotify = isSpotifyEmbed(src);
  // A YouTube video without a height of its own fits the widget's width at 16:9, like the player itself.
  const size: React.CSSProperties =
    youtube && !height ? { aspectRatio: "16 / 9" } : { height: height ?? (spotify ? 152 : 300) };
  return (
    <div className="card overflow-hidden">
      {cfg.title && <div className="px-4 pt-3 text-sm font-semibold">{cfg.title}</div>}
      {youtube ? (
        <VideoSlot id={widget.id} src={src} title={cfg.title || t("YouTube video")} style={size} />
      ) : spotify ? (
        <VideoSlot id={widget.id} src={src} title={cfg.title || t("Spotify")} style={size} kind="spotify" />
      ) : (
        <iframe
          data-embed-frame
          src={src}
          title={cfg.title || t("Embedded page")}
          className="block w-full border-0"
          style={size}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          // YouTube refuses to play without knowing which site embeds it (error 153), so send our origin.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </div>
  );
}

/** YouTube and Spotify play from the app-wide player (so they keep going on other pages); this is where it shows. */
function VideoSlot({
  id,
  src,
  title,
  style,
  kind = "youtube",
}: {
  id: string;
  src: string;
  title: string;
  style: React.CSSProperties;
  kind?: PlayerKind;
}) {
  const ref = useVideoSlot(id, src, title, kind);
  return (
    <div
      ref={ref}
      data-embed-frame
      className={`block w-full ${kind === "youtube" ? "bg-black" : "rounded-xl bg-hover"}`}
      style={style}
    />
  );
}

/** A YouTube link (watch, youtu.be, shorts, live, embed, playlist) as its embeddable address. */
function youtubeEmbed(url: URL): string | null {
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const isYt = host === "youtube.com" || host === "youtube-nocookie.com";
  if (!isYt && host !== "youtu.be") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be") id = parts[0] ?? null;
  else if (url.searchParams.get("v")) id = url.searchParams.get("v");
  else if (["shorts", "live", "embed", "v"].includes(parts[0]) && parts[1] && parts[1] !== "videoseries") id = parts[1];
  const list = url.searchParams.get("list");
  const params = new URLSearchParams();
  // Start time: ?t=90, ?t=1m30s or ?start=90
  const t = url.searchParams.get("t") ?? url.searchParams.get("start");
  if (t) {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
    const secs = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
    if (secs > 0) params.set("start", String(secs));
  }
  if (id && /^[\w-]{6,}$/.test(id)) {
    if (list) params.set("list", list);
    const q = params.toString();
    return `https://www.youtube-nocookie.com/embed/${id}${q ? `?${q}` : ""}`;
  }
  if (list) {
    params.set("list", list);
    return `https://www.youtube-nocookie.com/embed/videoseries?${params}`;
  }
  return null;
}

/** A Spotify link (open.spotify.com/…, spotify:track:…) as its embed address, or null. */
function spotifyEmbed(raw: string): string | null {
  const s = raw.trim();
  const uri = /^spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]+)$/.exec(s);
  if (uri) return `https://open.spotify.com/embed/${uri[1]}/${uri[2]}`;
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (url.hostname !== "open.spotify.com") return null;
    const parts = url.pathname
      .replace(/^\/intl-[a-z]{2}(-[a-z]{2})?/i, "")
      .split("/")
      .filter((x) => x && x !== "embed");
    const [type, id] = parts;
    if (!["track", "album", "playlist", "artist", "episode", "show"].includes(type) || !id) return null;
    return `https://open.spotify.com/embed/${type}/${id}`;
  } catch {
    return null;
  }
}

function isSpotifyEmbed(url: string) {
  return /^https:\/\/open\.spotify\.com\/embed\//.test(url);
}

function isYoutubeEmbed(url: string) {
  return /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(url);
}

/** Turns normal share links into their embeddable version where we know how. */
function toEmbedUrl(raw: string) {
  const s = raw.trim();
  if (!s) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return s;
  }
  const yt = youtubeEmbed(url);
  if (yt) return yt;
  if (url.hostname === "open.spotify.com") return spotifyEmbed(s) ?? url.toString();
  return url.toString();
}

export function EmbedEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"embed">(widget);
  const { update } = useData();
  const height = widget.h ?? cfg.height;
  // Size lives on the widget (like every widget you drag), not in its settings.
  const setSize = (patch: { w?: number | null; h?: number | null }) =>
    update("widgets", widget.id, { ...patch, config: { ...cfg, height: undefined } } as unknown as Partial<Widget>);
  const youtube = isYoutubeEmbed(toEmbedUrl(cfg.url ?? ""));
  return (
    <div>
      <Field label={t("Link")}>
        <input
          className="input"
          placeholder="https://open.spotify.com/playlist/…"
          defaultValue={cfg.url ?? ""}
          // Saved as you type (not on leaving the field), so closing the window never loses the link.
          onChange={(e) => {
            const url = toEmbedUrl(e.target.value) || undefined;
            // A new YouTube link starts out fitted to the video; type a height to override it.
            if (url && url !== cfg.url && isYoutubeEmbed(url))
              update("widgets", widget.id, {
                h: null,
                config: { ...cfg, url, height: undefined },
              } as unknown as Partial<Widget>);
            else set({ url });
          }}
        />
      </Field>
      <WidgetTitle widget={widget} label={t("Title (optional)")} />
      <div className="grid grid-cols-2 gap-2">
        <PixelField
          label={t("Width (pixels)")}
          placeholder={t("Full width")}
          min={160}
          max={1000}
          value={widget.w}
          onChange={(w) => setSize({ w: w ?? null })}
        />
        <PixelField
          label={youtube ? t("Height (empty = 16:9)") : t("Height (pixels)")}
          placeholder={youtube ? t("Fit video") : "300"}
          min={60}
          max={1200}
          value={height}
          onChange={(h) => setSize({ h: h ?? null })}
        />
      </div>
      <p className="text-xs text-muted">
        {t(
          "Or drag the bottom-right corner of the widget to any size (hold Shift to keep 16:9); double-click the corner to reset. Spotify and YouTube links (videos, Shorts, live streams, playlists) are converted automatically. Some sites (like Google or Toledo) don't allow being shown inside other pages; for those, use a link button instead.",
        )}
      </p>
    </div>
  );
}

// =====================================================================
// Spotify: Spotify's own player for a song, album, playlist or podcast
// =====================================================================

/** Spotify's embed comes in three heights; each one shows more. */
type SpotifyStyle = NonNullable<WidgetConfigs["spotify"]["style"]>;
/**
 * Spotify's own player in three heights, and three styles in your theme's colors that draw their own cover,
 * song name and buttons (Spotify plays out of sight). Height 0: the style sizes itself.
 */
const SPOTIFY_STYLES: { id: SpotifyStyle; label: string; hint: string; height: number; themed?: boolean }[] = [
  { id: "mini", label: t("Mini"), hint: t("One slim bar"), height: 80 },
  { id: "compact", label: t("Compact"), hint: t("Cover and progress"), height: 152 },
  { id: "full", label: t("Next up"), hint: t("Big cover and the song list"), height: 352 },
  { id: "bar", label: t("Theme bar"), hint: t("Slim, in your theme's colors"), height: 0, themed: true },
  { id: "vinyl", label: t("Vinyl"), hint: t("A record that turns while it plays"), height: 0, themed: true },
  { id: "cover", label: t("Cover art"), hint: t("The cover fills the widget"), height: 300, themed: true },
];

export function SpotifyWidget({ widget, onEdit, liveH }: { widget: Widget; onEdit: () => void; liveH?: number }) {
  const { widgets } = useData();
  const cfg = widget.config as WidgetConfigs["spotify"];
  if (cfg.source === "account") return <SpotifyAccountGate title={cfg.title} compact={cfg.compact} />;
  const src = cfg.url ? spotifyEmbed(cfg.url) : null;
  if (!src) {
    return (
      <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
        {cfg.url
          ? t("That isn't a Spotify link. Click to fix it.")
          : t("🎵 Paste a Spotify link (playlist, album, song or podcast)")}
      </button>
    );
  }
  const style = SPOTIFY_STYLES.find((s) => s.id === (cfg.style ?? "compact")) ?? SPOTIFY_STYLES[1];
  const height = liveH ?? widget.h ?? style.height;
  // In focus mode, the same playlist as on your dashboard or My Day is the same player: the music just goes on.
  const twin =
    isFocusZone(widget.zone) &&
    widgets.find((w) => {
      const c = w.config as WidgetConfigs["spotify"];
      return (
        w.type === "spotify" && !isFocusZone(w.zone) && c.source !== "account" && !!c.url && spotifyEmbed(c.url) === src
      );
    });
  const player = twin ? twin.id : widget.id;
  return (
    <div>
      {cfg.title && <div className="px-1 pb-1.5 text-sm font-semibold">{cfg.title}</div>}
      {style.themed ? (
        <ThemedSpotify
          id={player}
          src={src}
          title={cfg.title || t("Spotify")}
          look={style.id as ThemedSpotifyStyle}
          height={height || undefined}
        />
      ) : (
        <VideoSlot id={player} src={src} title={cfg.title || t("Spotify")} style={{ height }} kind="spotify" />
      )}
    </div>
  );
}

export function SpotifyEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"spotify">(widget);
  const { update } = useData();
  const current = cfg.style ?? "compact";
  const bad = !!cfg.url && !spotifyEmbed(cfg.url);
  const account = cfg.source === "account";
  const { user } = useData();
  const allowed = useSpotifyAllowed(user?.email);
  // Only people on the site owner's list get the choice (Spotify lets 5 accounts log in).
  const sourcePicker =
    !allowed && !account ? null : (
      <div className="mb-3 grid grid-cols-2 gap-2">
        {(
          [
            ["link", t("Spotify link"), t("A playlist, album or song. Works for everyone.")],
            ["account", t("My Spotify account"), t("Log in: see and control what's playing on any device. Premium.")],
          ] as const
        ).map(([id, label, hint]) => (
          <button
            key={id}
            onClick={() => set({ source: id === "link" ? undefined : id })}
            className={`rounded-lg border px-2 py-2 text-left ${(account ? "account" : "link") === id ? "border-accent bg-hover" : "border-line"}`}
          >
            <span className="block text-sm font-medium">{label}</span>
            <span className="block text-xs text-muted">{hint}</span>
          </button>
        ))}
      </div>
    );
  if (account)
    return (
      <div>
        {sourcePicker}
        <span className="mb-1 block text-xs font-medium text-muted">{t("Style")}</span>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {(
            [
              [false, t("Standard"), t("Big cover, all the buttons and the time")],
              [true, t("Compact"), t("Everything on one slim row, handy in focus mode")],
            ] as const
          ).map(([compact, label, hint]) => (
            <button
              key={label}
              onClick={() => set({ compact })}
              aria-pressed={!!cfg.compact === compact}
              className={`rounded-lg border px-2 py-2 text-left ${!!cfg.compact === compact ? "border-accent bg-hover" : "border-line"}`}
            >
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-xs text-muted">{hint}</span>
            </button>
          ))}
        </div>
        {!cfg.compact && <WidgetTitle widget={widget} label={t("Title (optional)")} />}
        <p className="text-xs text-muted">
          {t(
            "Shows the song playing on your Spotify account, on any device (your phone, the Spotify app, this browser), with play/pause, previous, next, shuffle and a device picker. You log in once per device. Spotify only allows people the site owner added to its list, with Premium.",
          )}
        </p>
      </div>
    );
  return (
    <div>
      {sourcePicker}
      <Field label={t("Spotify link")}>
        <input
          className="input"
          placeholder="https://open.spotify.com/playlist/…"
          defaultValue={cfg.url ?? ""}
          onChange={(e) => set({ url: e.target.value.trim() || undefined })}
        />
      </Field>
      {bad && <p className="-mt-2 mb-3 text-xs text-danger">{t("Use a link from Spotify: Share › Copy link.")}</p>}
      <span className="mb-1 block text-xs font-medium text-muted">{t("Style")}</span>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {SPOTIFY_STYLES.map((s) => (
          <button
            key={s.id}
            // A new style starts at its own height (forgets a dragged height).
            onClick={() =>
              update("widgets", widget.id, { h: null, config: { ...cfg, style: s.id } } as unknown as Partial<Widget>)
            }
            className={`rounded-lg border px-2 py-2 text-left ${current === s.id ? "border-accent bg-hover" : "border-line"}`}
          >
            <span className="block text-sm font-medium">{s.label}</span>
            <span className="block text-xs text-muted">{s.hint}</span>
          </button>
        ))}
      </div>
      <WidgetTitle widget={widget} label={t("Title (optional)")} />
      <div className="grid grid-cols-2 gap-2">
        <PixelField
          label={t("Width (pixels)")}
          placeholder={t("Full width")}
          min={160}
          max={1000}
          value={widget.w}
          onChange={(w) => update("widgets", widget.id, { w: w ?? null } as unknown as Partial<Widget>)}
        />
        <PixelField
          label={t("Height (pixels)")}
          placeholder={String(SPOTIFY_STYLES.find((s) => s.id === current)?.height || t("Auto"))}
          min={60}
          max={1200}
          value={widget.h}
          onChange={(h) => update("widgets", widget.id, { h: h ?? null } as unknown as Partial<Widget>)}
        />
      </div>
      <p className="text-xs text-muted">
        {t(
          "Copy a link in Spotify with Share › Copy link. It plays whole songs when you're logged in to Spotify in this browser (open.spotify.com), otherwise 30-second previews. It keeps playing when you switch pages. Next up shows the songs of a playlist or album. Drag the widget's corner to resize it freely.",
        )}
      </p>
    </div>
  );
}

/**
 * A size in pixels, typed freely. It's only saved once it's a sensible number (min to max), so typing
 * "1" on the way to "190" never snaps the widget to the minimum. Leaving the field tidies up what's there.
 * Empty means the natural size.
 */
function PixelField({
  label,
  placeholder,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  min: number;
  max: number;
  value?: number;
  onChange: (px: number | undefined) => void;
}) {
  const [text, setText] = useState(value ? String(value) : "");
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value ? String(value) : "");
  }
  const parse = (t: string) => {
    const n = Math.round(Number(t));
    return t.trim() && Number.isFinite(n) ? n : null;
  };
  return (
    <Field label={label}>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        className="input"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = parse(e.target.value);
          if (n === null) {
            if (!e.target.value.trim()) onChange(undefined);
          } else if (n >= min && n <= max) onChange(n);
        }}
        onBlur={() => {
          const n = parse(text);
          const px = n === null ? undefined : Math.max(min, Math.min(max, n));
          setText(px ? String(px) : "");
          if (px !== value) onChange(px);
        }}
      />
    </Field>
  );
}

/** The account mode, only for people on the list; anyone else sees a short note (and can switch to a link). */
function SpotifyAccountGate({ title, compact }: { title?: string; compact?: boolean }) {
  const { user } = useData();
  const allowed = useSpotifyAllowed(user?.email);
  if (allowed === null) return null;
  if (!allowed)
    return (
      <div className="card p-4 text-center text-sm text-muted">
        {t("This Spotify widget uses a Spotify account. Open its settings to use a Spotify link instead.")}
      </div>
    );
  return <SpotifyAccountWidget title={title} compact={compact} />;
}
