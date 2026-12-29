"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Download, Share2 } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { dayRecap } from "@/lib/dayRecap";
import { formatMinutes, studyTasks, weekStart } from "@/lib/stats";
import type { Course } from "@/lib/types";
import { Icon } from "../Icon";
import { dateLocale, t } from "@/lib/i18n";

const DAY = 86400000;
const WD_LONG = [t("Monday"), t("Tuesday"), t("Wednesday"), t("Thursday"), t("Friday"), t("Saturday"), t("Sunday")];
const WD = [t("Mon"), t("Tue"), t("Wed"), t("Thu"), t("Fri"), t("Sat"), t("Sun")];

interface Recap {
  from: Date;
  label: string;
  minutes: number;
  prevMinutes: number;
  perDay: number[];
  /** Minutes on a break per day. */
  breaks: number[];
  studyDays: number;
  sessions: number;
  chapters: number;
  mastered: number;
  lessons: number;
  tasks: number;
  top: { course: Course | null; minutes: number }[];
}

function useRecap(from: Date): Recap {
  const { sessions, chapters, lessons, tasks: allTasks, courses, contexts } = useData();
  return useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => todayISO(new Date(from.getTime() + i * DAY + 3600000)));
    const prevFrom = todayISO(new Date(from.getTime() - 7 * DAY + 3600000));
    const inWeek = sessions.filter((s) => s.date >= days[0] && s.date <= days[6]);
    const perDay = days.map((d) => inWeek.filter((s) => s.date === d).reduce((a, s) => a + s.minutes, 0));
    const minutes = perDay.reduce((a, b) => a + b, 0);
    const prevMinutes = sessions
      .filter((s) => s.date >= prevFrom && s.date < days[0])
      .reduce((a, s) => a + s.minutes, 0);
    const tasks = studyTasks(allTasks, contexts);
    const inRange = (iso?: string | null) =>
      !!iso && todayISO(new Date(iso)) >= days[0] && todayISO(new Date(iso)) <= days[6];
    const done = chapters.filter((c) => (c.status === "ready" || c.status === "mastered") && inRange(c.status_at));
    const byCourse = new Map<string | null, number>();
    inWeek.forEach((s) => byCourse.set(s.course_id, (byCourse.get(s.course_id) ?? 0) + s.minutes));
    const top = [...byCourse.entries()]
      .map(([id, m]) => ({ course: courses.find((c) => c.id === id) ?? null, minutes: m }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 3);
    const end = new Date(from.getTime() + 6 * DAY);
    const label = `${from.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })} – ${end.toLocaleDateString(
      dateLocale(),
      { day: "numeric", month: "short" },
    )}`;
    return {
      from,
      label,
      minutes,
      prevMinutes,
      perDay,
      breaks: days.map((d) => dayRecap(sessions, d).onBreak),
      studyDays: perDay.filter((m) => m > 0).length,
      sessions: inWeek.length,
      chapters: done.length,
      mastered: done.filter((c) => c.status === "mastered").length,
      lessons: lessons.filter((l) => (l.status === "done" || l.status === "reviewed") && inRange(l.status_at)).length,
      tasks: tasks.filter((t) => inRange(t.completed_at)).length,
      top,
    };
  }, [from, sessions, chapters, lessons, allTasks, courses, contexts]);
}

function recapText(r: Recap) {
  const lines = [
    t("My study week ({label}) on studydough:", { label: r.label }),
    t("⏱ {formatMinutes} studied on {studyDays} {v}", {
      formatMinutes: formatMinutes(r.minutes),
      studyDays: r.studyDays,
      v: r.studyDays === 1 ? t("day") : t("days"),
    }),
    t("📚 {chapters} {v} ready{v2}", {
      chapters: r.chapters,
      v: r.chapters === 1 ? t("chapter") : t("chapters"),
      v2: r.mastered ? t(" ({mastered} mastered)", { mastered: r.mastered }) : "",
    }),
    t("✅ {tasks} {v} done", { tasks: r.tasks, v: r.tasks === 1 ? t("task") : t("tasks") }),
  ];
  if (r.lessons)
    lines.splice(
      3,
      0,
      t("🎓 {lessons} {v} caught up on", { lessons: r.lessons, v: r.lessons === 1 ? t("lesson") : t("lessons") }),
    );
  if (r.top[0]?.course) lines.push(t("🏆 Most time on {name}", { name: r.top[0].course.name }));
  return lines.join("\n");
}

/** Draws the recap as a 1080×1350 picture in the current theme's colors. */
async function drawRecap(r: Recap): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
  const bg = v("--bg", "#ffffff");
  const surface = v("--surface", "#ffffff");
  const text = v("--text", "#222222");
  const muted = v("--muted", "#777777");
  const line = v("--line", "#e5e5e5");
  const accent = v("--accent", "#2383e2");
  const hover = v("--hover", "#f1f1ef");
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";

  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const round = (x: number, y: number, w: number, h: number, rad: number, fill: string) => {
    g.beginPath();
    g.roundRect(x, y, w, h, rad);
    g.fillStyle = fill;
    g.fill();
  };
  round(60, 60, W - 120, H - 120, 40, surface);
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(60, 60, W - 120, H - 120, 40);
  g.stroke();

  // Logo
  try {
    const img = new Image();
    img.src = "/brand/mark.png";
    await img.decode();
    g.drawImage(img, 120, 120, 96, 96 * (img.height / img.width));
  } catch {}
  g.fillStyle = text;
  g.font = `700 40px ${font}`;
  g.fillText(t("My study week"), 240, 160);
  g.fillStyle = muted;
  g.font = `400 30px ${font}`;
  g.fillText(r.label, 240, 205);

  // Headline
  g.fillStyle = text;
  g.font = `800 150px ${font}`;
  g.fillText(formatMinutes(r.minutes), 120, 420);
  g.fillStyle = muted;
  g.font = `400 34px ${font}`;
  const diff = r.prevMinutes ? Math.round(((r.minutes - r.prevMinutes) / r.prevMinutes) * 100) : null;
  g.fillText(
    t("studied on {studyDays} of 7 days{v}", {
      studyDays: r.studyDays,
      v: diff !== null ? t(" · {v}{diff}% vs last week", { v: diff >= 0 ? "+" : "", diff: diff }) : "",
    }),
    124,
    475,
  );

  // Bars per day
  const max = Math.max(...r.perDay, 1);
  const bx = 120;
  const bw = (W - 240) / 7;
  const baseY = 800;
  const bh = 240;
  r.perDay.forEach((m, i) => {
    const h = Math.max(m ? 8 : 4, (m / max) * bh);
    round(bx + i * bw + 16, baseY - bh, bw - 32, bh, 14, hover);
    round(bx + i * bw + 16, baseY - h, bw - 32, h, 14, m ? accent : line);
    g.fillStyle = muted;
    g.font = `500 26px ${font}`;
    g.textAlign = "center";
    g.fillText(WD[i], bx + i * bw + bw / 2, baseY + 42);
  });
  g.textAlign = "left";

  // Tiles
  const tiles = [
    [String(r.chapters), r.chapters === 1 ? t("chapter ready") : t("chapters ready")],
    [String(r.tasks), r.tasks === 1 ? t("task done") : t("tasks done")],
    [String(r.sessions), r.sessions === 1 ? t("focus session") : t("focus sessions")],
  ];
  const tw = (W - 240 - 40) / 3;
  tiles.forEach(([n, l], i) => {
    const x = 120 + i * (tw + 20);
    round(x, 900, tw, 170, 24, hover);
    g.fillStyle = text;
    g.font = `800 64px ${font}`;
    g.fillText(n, x + 28, 985);
    g.fillStyle = muted;
    g.font = `400 26px ${font}`;
    g.fillText(l, x + 28, 1035);
  });

  // Top course
  if (r.top[0]) {
    g.fillStyle = muted;
    g.font = `400 28px ${font}`;
    g.fillText(t("Most time on"), 120, 1135);
    g.fillStyle = text;
    g.font = `700 38px ${font}`;
    let name = r.top[0].course?.name ?? t("No course");
    while (g.measureText(name).width > W - 420 && name.length > 4) name = name.slice(0, -2);
    if (name !== (r.top[0].course?.name ?? t("No course"))) name += "…";
    g.fillText(name, 120, 1185);
    g.fillStyle = muted;
    g.font = `500 30px ${font}`;
    g.textAlign = "right";
    g.fillText(formatMinutes(r.top[0].minutes), W - 120, 1185);
    g.textAlign = "left";
  }
  g.fillStyle = muted;
  g.font = `400 24px ${font}`;
  g.fillText("studydough", 120, H - 100);

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(t("No image")))), "image/png"));
}

/** The weekly recap card on the Stats tab, with share buttons. */
export function WeekRecap() {
  const [from, setFrom] = useState(() => weekStart());
  const r = useRecap(from);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const isThisWeek = from.getTime() === weekStart().getTime();
  const max = Math.max(...r.perDay, 1);
  const diff = r.prevMinutes ? Math.round(((r.minutes - r.prevMinutes) / r.prevMinutes) * 100) : null;
  const fileName = `studydough-week-${todayISO(from)}.png`;

  const download = async () => {
    setBusy(true);
    try {
      const blob = await drawRecap(r);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const file = new File([await drawRecap(r)], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: recapText(r) });
      else await navigator.share?.({ text: recapText(r) });
    } catch {
      // cancelled
    } finally {
      setBusy(false);
    }
  };
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <section className="card mb-6 p-5" data-recap>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t("Week recap")}</h2>
        <div className="flex items-center">
          <button
            className="icon-btn"
            onClick={() => setFrom(new Date(from.getTime() - 7 * DAY))}
            aria-label={t("Previous week")}
          >
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-28 text-center text-sm text-muted">{isThisWeek ? t("This week") : r.label}</span>
          <button
            className="icon-btn"
            disabled={isThisWeek}
            onClick={() => setFrom(weekStart(new Date(from.getTime() + 7 * DAY + 3600000)))}
            aria-label={t("Next week")}
          >
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            className="btn py-1 text-sm"
            onClick={() => {
              navigator.clipboard?.writeText(recapText(r));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t("Copied") : t("Copy text")}
          </button>
          <button className="btn py-1 text-sm" onClick={download} disabled={busy}>
            <Download size={14} /> {t("Image")}
          </button>
          {canShare && (
            <button className="btn btn-primary py-1 text-sm" onClick={share} disabled={busy}>
              <Share2 size={14} /> {t("Share")}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <div className="text-5xl font-extrabold tabular-nums">{formatMinutes(r.minutes)}</div>
          <p className="mt-1 text-sm text-muted">
            {t("studied on {studyDays} of 7 days", { studyDays: r.studyDays })}
            {diff !== null && (
              <>
                {" · "}
                <span style={{ color: diff >= 0 ? "var(--st-ready-fg)" : "var(--st-todo-fg)" }}>
                  {diff >= 0 ? "+" : ""}
                  {diff}%
                </span>{" "}
                {t("vs the week before")}
              </>
            )}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              [r.chapters, r.chapters === 1 ? t("chapter ready") : t("chapters ready")],
              [r.tasks, r.tasks === 1 ? t("task done") : t("tasks done")],
              [r.sessions, r.sessions === 1 ? t("session") : t("sessions")],
            ].map(([n, l]) => (
              <div key={String(l)} className="rounded-lg bg-hover p-3">
                <div className="text-2xl font-bold tabular-nums">{n}</div>
                <div className="text-xs text-muted">{l}</div>
              </div>
            ))}
          </div>
          {r.lessons > 0 && (
            <p className="mt-2 text-xs text-muted">
              {t("Plus {lessons} {v} done or reviewed.", {
                lessons: r.lessons,
                v: r.lessons === 1 ? t("lesson") : t("lessons"),
              })}
            </p>
          )}
        </div>
        <div>
          <div
            className="flex h-44 items-end gap-1 md:gap-2"
            role="group"
            aria-label={t("Study time per day")}
            onPointerLeave={() => setHover(null)}
          >
            {r.perDay.map((m, i) => (
              <button
                key={i}
                type="button"
                className="relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-1"
                aria-label={`${WD_LONG[i]}: ${formatMinutes(m)}${r.breaks[i] ? `, ${t("Breaks")} ${formatMinutes(r.breaks[i])}` : ""}`}
                onPointerEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <div
                  className="flex min-h-0 w-full flex-1 flex-col items-center justify-end transition-opacity"
                  style={{ opacity: hover === null || hover === i ? 1 : 0.45 }}
                >
                  <span className="shrink-0 text-[11px] leading-5 font-bold whitespace-nowrap tabular-nums md:text-sm md:leading-6">
                    {m > 0 && formatMinutes(m)}
                  </span>
                  {/* The bars share what's left under the times, so their heights stay comparable */}
                  <div
                    className="w-full max-w-10 rounded-t-[4px]"
                    style={{
                      height: `calc((100% - 24px) * ${Math.max(m ? 0.03 : 0.015, m / max)})`,
                      background: m ? "var(--accent)" : "var(--line)",
                    }}
                  />
                </div>
                <span className={`text-xs ${hover === i ? "text-text" : "text-muted"}`}>{WD[i]}</span>
                {hover === i && (
                  <span
                    className={`pointer-events-none absolute bottom-full z-10 mb-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-left text-xs whitespace-nowrap shadow-md ${i === 0 ? "left-0" : i === 6 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                  >
                    <span className="block font-medium">{WD_LONG[i]}</span>
                    <span className="block text-muted tabular-nums">
                      {t("Studied")} {formatMinutes(m)}
                    </span>
                    {r.breaks[i] > 0 && (
                      <span className="block text-muted tabular-nums">
                        {t("Breaks")} {formatMinutes(r.breaks[i])}
                      </span>
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>
          {r.top.length > 0 && (
            <div className="mt-4 space-y-1.5">
              {r.top.map((tk) => (
                <div key={tk.course?.id ?? "none"} className="flex items-center gap-2 text-sm">
                  {tk.course ? <Icon value={tk.course.icon} size={14} /> : <span className="w-3.5" />}
                  <span className="min-w-0 flex-1 truncate">{tk.course?.name ?? t("No course")}</span>
                  <span className="text-muted tabular-nums">{formatMinutes(tk.minutes)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
