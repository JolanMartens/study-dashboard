"use client";

import { useState } from "react";
import { BookOpen, Check, ChevronDown, ChevronRight, Minus, Plus, Trash2 } from "lucide-react";
import { todayISO, uid } from "@/lib/dates";
import { dayISO } from "@/lib/stats";
import type { Book, Habit, TagColor, Widget } from "@/lib/types";
import { TAG_COLORS, tagBg, tagFg } from "@/lib/constants";
import { ColorPicker, Field, Popover } from "../ui";
import { IconPicker } from "../IconPicker";
import { Icon } from "../Icon";
import { useWidgetConfig } from "./FocusWidgets";
import { t } from "@/lib/i18n";

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];

// =====================================================================
// Habit tracker
// =====================================================================

function habitStreak(log: Record<string, string[]>, id: string) {
  // Today still counts as "not broken" until it's over.
  let n = 0;
  let i = log[dayISO(0)]?.includes(id) ? 0 : 1;
  while (log[dayISO(-i)]?.includes(id)) {
    n++;
    i++;
  }
  return n;
}

export function HabitsWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const [cfg, set] = useWidgetConfig<"habits">(widget);
  const habits = cfg.habits ?? [];
  const log = cfg.log ?? {};
  const days = cfg.days ?? 7;
  const dates = Array.from({ length: days }, (_, i) => dayISO(i - days + 1));

  const toggle = (date: string, id: string) => {
    const has = log[date]?.includes(id);
    const next = {
      ...log,
      [date]: has ? log[date].filter((x) => x !== id) : [...(log[date] ?? []), id],
    };
    // Keep the saved history small: drop days older than 120 days.
    const cutoff = dayISO(-120);
    for (const d of Object.keys(next)) if (d < cutoff || next[d].length === 0) delete next[d];
    set({ log: next });
  };

  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || t("Habits")}</h3>
      {habits.length === 0 ? (
        <button onClick={onEdit} className="w-full py-3 text-sm text-muted">
          <Plus size={14} className="mr-1 inline" /> {t("Add your first habit")}
        </button>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-[11px] text-muted">
                <th />
                {dates.map((d) => (
                  <th key={d} className="w-6 font-normal" title={d}>
                    {days <= 7 ? WEEKDAY[new Date(d + "T12:00").getDay()] : Number(d.slice(8))}
                  </th>
                ))}
                <th className="w-8 font-normal" title={t("Streak")}>
                  🔥
                </th>
              </tr>
            </thead>
            <tbody>
              {habits.map((h) => (
                <tr key={h.id}>
                  <td className="max-w-0 pr-2">
                    <span className="flex items-center gap-1.5 truncate">
                      <Icon value={h.icon} size={14} />
                      <span className="truncate">{h.name}</span>
                    </span>
                  </td>
                  {dates.map((d) => {
                    const done = log[d]?.includes(h.id);
                    const today = d === todayISO();
                    return (
                      <td key={d} className="text-center">
                        <button
                          onClick={() => toggle(d, h.id)}
                          title={`${h.name}, ${d}${done ? " (done)" : ""}`}
                          aria-pressed={done}
                          className={`mx-auto flex h-5 w-5 items-center justify-center rounded-md transition-transform active:scale-90 ${
                            today && !done ? "ring-1 ring-[var(--muted)]" : ""
                          }`}
                          style={{
                            background: done ? tagFg(h.color) : "var(--hover)",
                          }}
                        >
                          {done && <Check size={12} strokeWidth={3} className="text-[var(--surface)]" />}
                        </button>
                      </td>
                    );
                  })}
                  <td className="text-center text-xs tabular-nums text-muted">{habitStreak(log, h.id) || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function HabitsEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"habits">(widget);
  const habits = cfg.habits ?? [];
  const [name, setName] = useState("");
  const setHabits = (next: Habit[]) => set({ habits: next });
  const add = () => {
    if (!name.trim()) return;
    const color = TAG_COLORS[(habits.length + 4) % TAG_COLORS.length];
    setHabits([...habits, { id: uid(), name: name.trim(), icon: "✅", color }]);
    setName("");
  };
  return (
    <div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={t("Habits")}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={t("Days shown")}>
        <div className="flex gap-1">
          {[5, 7, 10, 14].map((n) => (
            <button
              key={n}
              onClick={() => set({ days: n })}
              className={`rounded-md border px-3 py-1 text-sm ${(cfg.days ?? 7) === n ? "border-accent bg-hover" : "border-line"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("Habits")}>
        <div className="flex flex-col gap-1">
          {habits.map((h) => (
            <div key={h.id} className="flex items-center gap-2">
              <IconPicker
                size="sm"
                value={h.icon}
                onChange={(icon) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, icon } : x)))}
              />
              <input
                className="input flex-1 py-1"
                value={h.name}
                onChange={(e) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)))}
              />
              <ColorDot
                value={h.color}
                onChange={(color) => setHabits(habits.map((x) => (x.id === h.id ? { ...x, color } : x)))}
              />
              <button
                className="icon-btn"
                title={t("Remove")}
                onClick={() => setHabits(habits.filter((x) => x.id !== h.id))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <input
              className="input flex-1"
              placeholder={t("e.g. Drink water, Read 20 min, Gym")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <button className="btn" onClick={add}>
              <Plus size={14} /> {t("Add")}
            </button>
          </div>
        </div>
      </Field>
      <p className="text-xs text-muted">{t("Click a square to tick a day. Today has a thin outline.")}</p>
    </div>
  );
}

function ColorDot({ value, onChange }: { value: TagColor; onChange: (c: TagColor) => void }) {
  return (
    <Popover
      width={230}
      align="right"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          title={t("Color")}
          className="h-6 w-6 shrink-0 rounded-full border border-line"
          style={{ background: tagFg(value) }}
        />
      )}
    >
      {(close) => (
        <div className="p-2">
          <ColorPicker
            value={value}
            onChange={(c) => {
              onChange(c);
              close();
            }}
          />
        </div>
      )}
    </Popover>
  );
}

// =====================================================================
// Reading progress
// =====================================================================

export function ReadingWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const [cfg, set] = useWidgetConfig<"reading">(widget);
  const books = cfg.books ?? [];
  const reading = books.filter((b) => b.status === "reading");
  const finished = books.filter((b) => b.status === "finished");
  const [showDone, setShowDone] = useState(false);
  const patch = (id: string, p: Partial<Book>) => set({ books: books.map((b) => (b.id === id ? { ...b, ...p } : b)) });
  const setPage = (b: Book, page: number) => {
    const clamped = Math.max(0, Math.min(b.total || 99999, Math.round(page)));
    patch(b.id, { page: clamped });
  };

  return (
    <div className="card p-4">
      <h3 className="mb-3 text-sm font-semibold">{cfg.title || t("Reading")}</h3>
      {reading.length === 0 && (
        <button onClick={onEdit} className="w-full py-2 text-sm text-muted">
          <BookOpen size={14} className="mr-1 inline" /> {t("Add the book you're reading")}
        </button>
      )}
      <div className="flex flex-col gap-3">
        {reading.map((b) => {
          const pct = b.total ? Math.min(100, (b.page / b.total) * 100) : 0;
          const done = b.total > 0 && b.page >= b.total;
          return (
            <div key={b.id} className="flex gap-3">
              <div
                className="flex h-14 w-10 shrink-0 items-end rounded-sm rounded-r-md p-1 text-[9px] font-semibold leading-tight shadow-sm"
                style={{
                  background: tagBg(b.color),
                  color: tagFg(b.color),
                }}
                aria-hidden
              >
                <span className="line-clamp-3">{b.title}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium" title={b.title}>
                  {b.title}
                </div>
                {b.author && <div className="truncate text-xs text-muted">{b.author}</div>}
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-hover">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      background: tagFg(b.color),
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center gap-1 text-xs text-muted">
                  <button
                    className="icon-btn h-5 w-5"
                    title={t("Previous page")}
                    onClick={() => setPage(b, b.page - 1)}
                  >
                    <Minus size={12} />
                  </button>
                  <span className="tabular-nums">
                    {t("p.")}{" "}
                    <input
                      key={b.page}
                      className="w-10 rounded bg-transparent text-center tabular-nums outline-none hover:bg-hover focus:bg-hover"
                      defaultValue={b.page}
                      inputMode="numeric"
                      aria-label={t("Current page")}
                      onBlur={(e) => setPage(b, Number(e.target.value) || 0)}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    />
                    {b.total > 0 && ` / ${b.total}`}
                  </span>
                  <button className="icon-btn h-5 w-5" title={t("Next page")} onClick={() => setPage(b, b.page + 1)}>
                    <Plus size={12} />
                  </button>
                  <span className="ml-auto">
                    {done ? (
                      <button
                        className="font-medium text-accent"
                        onClick={() =>
                          patch(b.id, {
                            status: "finished",
                            finished_at: todayISO(),
                          })
                        }
                      >
                        {t("Mark finished")}
                      </button>
                    ) : (
                      b.total > 0 && `${Math.round(pct)}%`
                    )}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {finished.length > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          <button className="flex items-center gap-1 text-xs text-muted" onClick={() => setShowDone((s) => !s)}>
            {showDone ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            {t("{length} finished", { length: finished.length })}
          </button>
          {showDone && (
            <ul className="mt-1 flex flex-col gap-0.5 text-xs">
              {finished.map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span className="truncate">✓ {b.title}</span>
                  <span className="shrink-0 text-muted">{b.finished_at}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ReadingEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useWidgetConfig<"reading">(widget);
  const books = cfg.books ?? [];
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [total, setTotal] = useState("");
  const setBooks = (next: Book[]) => set({ books: next });
  const patch = (id: string, p: Partial<Book>) => setBooks(books.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const add = () => {
    if (!title.trim()) return;
    setBooks([
      ...books,
      {
        id: uid(),
        title: title.trim(),
        author: author.trim() || undefined,
        page: 0,
        total: Math.max(0, Number(total) || 0),
        status: "reading",
        color: TAG_COLORS[(books.length + 5) % TAG_COLORS.length],
      },
    ]);
    setTitle("");
    setAuthor("");
    setTotal("");
  };
  return (
    <div>
      <Field label={t("Title")}>
        <input
          className="input"
          placeholder={t("Reading")}
          value={cfg.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label={t("Books")}>
        <div className="flex flex-col gap-1">
          {books.map((b) => (
            <div key={b.id} className="flex items-center gap-2">
              <ColorDot value={b.color} onChange={(color) => patch(b.id, { color })} />
              <input
                className="input flex-1 py-1"
                value={b.title}
                onChange={(e) => patch(b.id, { title: e.target.value })}
              />
              <input
                className="input w-20 py-1"
                type="number"
                min={0}
                title={t("Total pages")}
                value={b.total || ""}
                placeholder="pages"
                onChange={(e) =>
                  patch(b.id, {
                    total: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <select
                className="input w-28 py-1 text-sm"
                value={b.status}
                onChange={(e) => patch(b.id, { status: e.target.value as Book["status"] })}
              >
                <option value="reading">{t("Reading")}</option>
                <option value="finished">{t("Finished")}</option>
              </select>
              <button
                className="icon-btn"
                title={t("Remove")}
                onClick={() => setBooks(books.filter((x) => x.id !== b.id))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </Field>
      <div className="mb-2 grid grid-cols-[1fr_1fr_90px_auto] gap-2">
        <input
          className="input"
          placeholder={t("Book title")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <input
          className="input"
          placeholder={t("Author (optional)")}
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <input
          className="input"
          type="number"
          min={0}
          placeholder={t("Pages")}
          value={total}
          onChange={(e) => setTotal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="btn" onClick={add}>
          <Plus size={14} /> {t("Add")}
        </button>
      </div>
      <p className="text-xs text-muted">{t("Update your page with + and −, or click the page number and type it.")}</p>
    </div>
  );
}
