"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, Flame, RotateCcw } from "lucide-react";
import { useData } from "@/lib/data";
import { daysUntil, todayISO } from "@/lib/dates";
import { addDays, isRestDay, DEFAULT_SLOTS } from "@/lib/plan";
import { confetti } from "@/lib/confetti";
import { formatMinutes, minutesOn, streak, weekMinutes } from "@/lib/stats";
import { getBackend, type PublicProfile } from "@/lib/backend";
import type { PlanBlock, Widget, WidgetConfigs } from "@/lib/types";
import { Field } from "../ui";
import { Icon } from "../Icon";
import { useWidgetConfig } from "./FocusWidgets";

// =====================================================================
// Today's plan: the exam planner blocks for today
// =====================================================================

export function TodayPlanWidget({ widget }: { widget: Widget }) {
  const { blocks, courses, chapters, profile, toggleBlockDone } = useData();
  const cfg = widget.config as WidgetConfigs["todayplan"];
  const slots = profile?.plan_slots?.length ? profile.plan_slots : DEFAULT_SLOTS;
  const today = todayISO();
  const days = cfg.showTomorrow ? [today, addDays(today, 1)] : [today];

  const row = (b: PlanBlock) => {
    const course = courses.find((c) => c.id === b.course_id);
    const chapter = chapters.find((c) => c.id === b.chapter_id);
    const label = b.kind === "custom" ? b.text : (chapter?.title ?? "Whole course");
    return (
      <div key={b.id} className="flex items-start gap-2 py-1 text-sm">
        <button
          onClick={(e) => {
            const next = toggleBlockDone(b);
            if (next === "ready" || next === "mastered") {
              const r = e.currentTarget.getBoundingClientRect();
              confetti({ x: r.left + 8, y: r.top + 8 }, next === "mastered" ? "big" : "small");
            }
          }}
          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line"
          style={b.done ? { background: "var(--st-ready)", borderColor: "var(--st-ready)", color: "#fff" } : undefined}
          aria-pressed={b.done}
          title={b.done ? "Mark as not done" : "Done (moves the chapter forward)"}
        >
          {b.done && <Check size={11} strokeWidth={3} />}
        </button>
        <div className={`min-w-0 flex-1 ${b.done ? "text-muted line-through" : ""}`}>
          <div className="truncate">
            {b.kind === "review" && <RotateCcw size={11} className="mr-1 inline align-[-1px] text-muted" />}
            {b.kind === "review" ? "Review: " : ""}
            {label}
          </div>
          {course && b.kind !== "custom" && (
            <div className="flex items-center gap-1 truncate text-xs text-muted">
              <Icon value={course.icon} size={11} /> {course.name}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Today's plan"}</h3>
        <Link href="/exams" className="text-xs text-muted hover:text-text">
          Open planner
        </Link>
      </div>
      {days.map((d, di) => {
        const list = blocks.filter((b) => b.date === d);
        return (
          <div key={d} className={di ? "mt-3 border-t border-line pt-2" : ""}>
            {cfg.showTomorrow && <div className="mb-1 text-xs font-medium text-muted">{di ? "Tomorrow" : "Today"}</div>}
            {list.length === 0 ? (
              <p className="py-1 text-sm text-muted">
                {isRestDay(d, profile) ? "Rest day. Enjoy it." : "Nothing planned."}
              </p>
            ) : (
              slots.map((name, s) => {
                const here = list.filter((b) => Math.min(b.slot, slots.length - 1) === s);
                if (!here.length) return null;
                return (
                  <div key={s}>
                    {slots.length > 1 && (
                      <div className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted">{name}</div>
                    )}
                    {here.map(row)}
                  </div>
                );
              })
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Title and "also show tomorrow" (used by Today's plan and Today's classes). */
export function TodayPlanEditor({ widget, def = "Today's plan" }: { widget: Widget; def?: string }) {
  const [cfg, set] = useWidgetConfig<"todayplan">(widget);
  return (
    <div>
      <Field label="Title">
        <input
          className="input"
          placeholder={def}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.showTomorrow} onChange={(e) => set({ showTomorrow: e.target.checked })} />
        Also show tomorrow
      </label>
    </div>
  );
}

// =====================================================================
// Next exams: countdown and how ready you are
// =====================================================================

export function ExamsWidget({ widget }: { widget: Widget }) {
  const { exams, courses, chapters } = useData();
  const cfg = widget.config as WidgetConfigs["exams"];
  const next = exams.filter((e) => e.date >= todayISO()).slice(0, cfg.count ?? 3);
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Next exams"}</h3>
        <Link href="/exams" className="text-xs text-muted hover:text-text">
          All exams
        </Link>
      </div>
      {next.length === 0 && (
        <Link href="/exams" className="block py-2 text-sm text-muted hover:text-text">
          <CalendarClock size={14} className="mr-1 inline" /> Add your exams
        </Link>
      )}
      <div className="flex flex-col gap-3">
        {next.map((e, i) => {
          const course = courses.find((c) => c.id === e.course_id);
          const list = chapters.filter((c) => c.course_id === e.course_id);
          const ready = list.filter((c) => c.status === "ready" || c.status === "mastered").length;
          const left = daysUntil(e.date);
          return (
            <div key={e.id} className="flex items-center gap-3">
              <div
                className="flex w-12 shrink-0 flex-col items-center rounded-lg py-1"
                style={{
                  background: left <= 3 ? "var(--st-todo)" : "var(--hover)",
                  color: left <= 3 ? "#fff" : "var(--text)",
                }}
              >
                <span className={`${i === 0 ? "text-xl" : "text-lg"} font-bold leading-none tabular-nums`}>{left}</span>
                <span className="text-[10px] leading-tight opacity-80">{left === 1 ? "day" : "days"}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 truncate text-sm font-medium">
                  {course && <Icon value={course.icon} size={13} />}
                  <span className="truncate">{e.title || course?.name || "Exam"}</span>
                </div>
                <div className="text-xs text-muted">
                  {new Date(e.date + "T12:00").toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                  {e.time && ` · ${e.time}`}
                </div>
                {list.length > 0 && (
                  <div
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover"
                    title={`${ready}/${list.length} ready`}
                  >
                    <div
                      className="h-full rounded-full bg-[var(--st-ready)]"
                      style={{ width: `${(ready / list.length) * 100}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CountEditor({ widget, label, def }: { widget: Widget; label: string; def: string }) {
  const [cfg, set] = useWidgetConfig<"exams">(widget);
  return (
    <div>
      <Field label="Title">
        <input
          className="input"
          placeholder={def}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={label}>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => set({ count: n })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.count ?? 3) === n ? "border-accent bg-hover" : "border-line"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

// =====================================================================
// Friends: who's studying now and this week's top
// =====================================================================

export function FriendsWidget({ widget }: { widget: Widget }) {
  const { profile, user, sessions, tasks } = useData();
  const cfg = widget.config as WidgetConfigs["friends"];
  const [friends, setFriends] = useState<PublicProfile[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const key = (profile?.friends ?? []).join(",");

  const refresh = useCallback(async () => {
    setNow(Date.now());
    setFriends(key ? await getBackend().getPublicProfiles(key.split(",")) : []);
  }, [key]);

  useEffect(() => {
    let alive = true;
    const run = () => alive && refresh();
    const first = setTimeout(run, 0);
    const id = setInterval(run, 60_000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  const studying = friends.filter((f) => f.studying && new Date(f.studying.until).getTime() > now);
  const me = {
    uid: user?.uid ?? "me",
    name: "You",
    weekMinutes: weekMinutes(sessions),
    streak: streak(sessions, tasks).days,
    todayMinutes: minutesOn(sessions, todayISO()),
  };
  const board = [me, ...friends].sort((a, b) => b.weekMinutes - a.weekMinutes).slice(0, cfg.count ?? 3);

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{cfg.title || "Friends"}</h3>
        <Link href="/social" className="text-xs text-muted hover:text-text">
          Social
        </Link>
      </div>
      {!key ? (
        <Link href="/social" className="block py-2 text-sm text-muted hover:text-text">
          Add friends on the Social tab to see them here.
        </Link>
      ) : (
        <>
          <div className="mb-2 text-xs text-muted">
            {studying.length
              ? `Studying now: ${studying.map((f) => f.name + (f.studying?.course ? ` (${f.studying.course})` : "")).join(", ")}`
              : "Nobody is studying right now."}
          </div>
          {board.map((p, i) => (
            <div key={p.uid} className="flex items-center gap-2 py-1 text-sm">
              <span className="w-4 text-center text-xs font-semibold tabular-nums text-muted">{i + 1}</span>
              <span className={`min-w-0 flex-1 truncate ${p.name === "You" ? "font-semibold" : ""}`}>{p.name}</span>
              <span className="flex items-center gap-0.5 text-xs text-muted" title="Streak">
                <Flame size={11} color="var(--st-mastered)" /> {p.streak}
              </span>
              <span className="w-14 text-right text-xs tabular-nums">{formatMinutes(p.weekMinutes)}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
