"use client";

import { useHashOpen } from "@/lib/useHashOpen";
import { tagBg, tagFg } from "@/lib/constants";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarSync,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useData } from "@/lib/data";
import { uid } from "@/lib/dates";
import {
  CLASS_KINDS,
  addDaysDate,
  forgetFeed,
  hhmm,
  linkKey,
  matchCourse,
  mondayOf,
  testFeed,
  useTimetable,
  type TimetableEvent,
} from "@/lib/timetable";
import type { ClassEntry, ClassKind, TagColor, TimetableFeed } from "@/lib/types";
import { ColorPicker, Field, Modal } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useIsPhone } from "@/lib/useIsPhone";

const HOUR_PX = 52;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function TimetablePage() {
  const { profile, setProfile } = useData();
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [editing, setEditing] = useState<ClassEntry | "new" | null>(null);
  const [showing, setShowing] = useState<TimetableEvent | null>(null);
  const [feedsOpen, setFeedsOpen] = useState(false);
  useHashOpen("calendar-links", () => setFeedsOpen(true));
  const end = addDaysDate(week, 7);
  const { events, errors, loading, feeds } = useTimetable(week, end);

  const hasWeekend = events.some((e) => e.start.getDay() === 0 || e.start.getDay() === 6);
  const showWeekend = !!profile?.timetable_weekend || hasWeekend;
  const days = Array.from({ length: showWeekend ? 7 : 5 }, (_, i) => addDaysDate(week, i));
  // Phones show one day at a time, picked from a row of day buttons
  const isPhone = useIsPhone();
  const [pickedDay, setPickedDay] = useState(() => (new Date().getDay() + 6) % 7);
  const dayIdx = Math.min(pickedDay, days.length - 1);
  const shown = isPhone ? [days[dayIdx]] : days;
  const cols = `${isPhone ? 44 : 52}px repeat(${shown.length}, minmax(0, 1fr))`;

  const timed = events.filter((e) => !e.allDay);
  const allDay = events.filter((e) => e.allDay);
  const firstHour = Math.min(8, ...timed.map((e) => e.start.getHours()));
  const lastHour = Math.max(18, ...timed.map((e) => (e.end.getMinutes() ? e.end.getHours() + 1 : e.end.getHours())));
  const hours = Array.from({ length: Math.max(1, lastHour - firstHour) }, (_, i) => firstHour + i);

  const thisWeek = mondayOf(new Date()).getTime() === week.getTime();
  const weekLabel = `${week.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${addDaysDate(
    week,
    days.length - 1,
  ).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
  const feedErrors = feeds.filter((f) => errors[f.url]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <h1 className="page-title text-3xl font-bold">Timetable</h1>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setEditing("new")}>
            <Plus size={14} /> Add class
          </button>
          <button className="btn" onClick={() => setFeedsOpen(true)} title="TimeEdit or any other calendar link">
            <CalendarSync size={14} /> Calendar links{feeds.length > 0 && ` (${feeds.length})`}
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="icon-btn" onClick={() => setWeek(addDaysDate(week, -7))} aria-label="Previous week">
          <ChevronLeft size={16} />
        </button>
        <button className="btn" disabled={thisWeek} onClick={() => setWeek(mondayOf(new Date()))}>
          This week
        </button>
        <button className="icon-btn" onClick={() => setWeek(addDaysDate(week, 7))} aria-label="Next week">
          <ChevronRight size={16} />
        </button>
        <span className="ml-1 font-medium">{weekLabel}</span>
        {loading && <RefreshCw size={13} className="animate-spin text-muted" aria-label="Loading calendars" />}
        <label className="flex items-center gap-2 text-sm text-muted sm:ml-auto">
          <input
            type="checkbox"
            checked={!!profile?.timetable_weekend}
            onChange={(e) => setProfile({ timetable_weekend: e.target.checked })}
          />
          Always show the weekend
        </label>
      </div>

      {feedErrors.length > 0 && (
        <div
          className="mb-3 rounded-md px-3 py-2 text-sm"
          style={{ background: "var(--st-todo-bg)", color: "var(--st-todo-fg)" }}
        >
          {feedErrors.map((f) => (
            <div key={f.id}>
              Couldn&apos;t load <b>{f.name}</b>: {errors[f.url]}
            </div>
          ))}
        </div>
      )}

      {events.length === 0 && !loading && (profile?.timetable?.length ?? 0) + feeds.length === 0 && (
        <div className="card mb-4 p-6 text-center text-sm text-muted">
          <p className="mb-1 font-medium text-text">Your week at a glance</p>
          Add your classes by hand, or paste a calendar link from TimeEdit (or Google Calendar, Outlook, …) under{" "}
          <button className="text-accent underline" onClick={() => setFeedsOpen(true)}>
            Calendar links
          </button>
          , and it stays up to date by itself.
        </div>
      )}

      {isPhone && (
        <div className="mb-3 flex gap-1">
          {days.map((d, i) => {
            const today = d.toDateString() === new Date().toDateString();
            const count = events.filter((e) => !e.allDay && e.start.toDateString() === d.toDateString()).length;
            return (
              <button
                key={d.getTime()}
                onClick={() => setPickedDay(i)}
                className={`flex flex-1 flex-col items-center rounded-lg border py-1.5 text-xs ${
                  i === dayIdx ? "border-accent bg-accent text-accent-fg" : "border-line"
                }`}
              >
                <span className={i === dayIdx ? "" : "text-muted"}>{WEEKDAYS[(d.getDay() + 6) % 7]}</span>
                <span className={`text-sm tabular-nums ${today || i === dayIdx ? "font-semibold" : "font-medium"}`}>
                  {d.getDate()}
                </span>
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${count ? (i === dayIdx ? "bg-accent-fg" : "bg-accent") : ""}`}
                />
              </button>
            );
          })}
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <div className={isPhone ? "" : "min-w-[640px]"}>
          {/* Day headers */}
          <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
            <div />
            {shown.map((d) => {
              const today = d.toDateString() === new Date().toDateString();
              return (
                <div key={d.getTime()} className="border-l border-line px-2 py-2 text-sm">
                  <span className="text-muted">{WEEKDAYS[(d.getDay() + 6) % 7]}</span>{" "}
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 tabular-nums ${
                      today ? "bg-accent font-semibold text-accent-fg" : "font-medium"
                    }`}
                  >
                    {d.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          {/* All-day events */}
          {allDay.length > 0 && (
            <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
              <div className="px-1 py-1 text-[10px] text-muted">All day</div>
              {shown.map((d) => (
                <div key={d.getTime()} className="flex flex-col gap-0.5 border-l border-line p-1">
                  {allDay
                    .filter((e) => e.start <= d && e.end > d)
                    .map((e) => (
                      <button
                        key={e.id}
                        onClick={() => setShowing(e)}
                        className="truncate rounded px-1.5 py-0.5 text-left text-xs"
                        style={{ background: tagBg(e.color), color: tagFg(e.color) }}
                      >
                        {e.title}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}

          {/* Hours */}
          <div className="relative grid" style={{ gridTemplateColumns: cols }}>
            <div>
              {hours.map((h) => (
                <div key={h} className="relative text-right text-[11px] text-muted" style={{ height: HOUR_PX }}>
                  <span className="absolute -top-2 right-2">
                    {h > firstHour ? `${String(h).padStart(2, "0")}:00` : ""}
                  </span>
                </div>
              ))}
            </div>
            {shown.map((d) => (
              <DayColumn
                key={d.getTime()}
                day={d}
                firstHour={firstHour}
                hours={hours.length}
                events={timed.filter((e) => e.start.toDateString() === d.toDateString())}
                onOpen={(e) =>
                  e.classId ? setEditing(profile?.timetable?.find((c) => c.id === e.classId) ?? null) : setShowing(e)
                }
              />
            ))}
          </div>
        </div>
      </div>

      {editing && <ClassModal entry={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {showing && <EventModal event={showing} onClose={() => setShowing(null)} />}
      {feedsOpen && <FeedsModal onClose={() => setFeedsOpen(false)} />}
    </div>
  );
}

/** Puts overlapping classes side by side. */
function layoutColumns(events: TimetableEvent[]) {
  const placed: { e: TimetableEvent; col: number; cols: number }[] = [];
  let cluster: typeof placed = [];
  let clusterEnd = 0;
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((p) => p.col + 1));
    cluster.forEach((p) => (p.cols = cols));
    cluster = [];
  };
  for (const e of events) {
    if (e.start.getTime() >= clusterEnd) flush();
    const taken = new Set(cluster.filter((p) => p.e.end > e.start).map((p) => p.col));
    let col = 0;
    while (taken.has(col)) col++;
    const p = { e, col, cols: 1 };
    cluster.push(p);
    placed.push(p);
    clusterEnd = Math.max(clusterEnd, e.end.getTime());
  }
  flush();
  return placed;
}

function DayColumn({
  day,
  firstHour,
  hours,
  events,
  onOpen,
}: {
  day: Date;
  firstHour: number;
  hours: number;
  events: TimetableEvent[];
  onOpen: (e: TimetableEvent) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const isToday = day.toDateString() === now.toDateString();
  const minutesFromTop = (d: Date) => (d.getHours() - firstHour) * 60 + d.getMinutes();
  const placed = useMemo(() => layoutColumns(events), [events]);

  return (
    <div className="relative border-l border-line" style={{ height: hours * HOUR_PX }}>
      {Array.from({ length: hours }, (_, i) => (
        <div key={i} className="border-b border-line/60" style={{ height: HOUR_PX }} />
      ))}
      {placed.map(({ e, col, cols }) => {
        const top = (minutesFromTop(e.start) / 60) * HOUR_PX;
        const height = Math.max(20, ((e.end.getTime() - e.start.getTime()) / 3600000) * HOUR_PX - 2);
        const past = e.end < now;
        return (
          <button
            key={e.id}
            onClick={() => onOpen(e)}
            className={`absolute flex flex-col justify-start overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left text-xs leading-tight shadow-sm hover:brightness-95 ${
              past ? "opacity-60" : ""
            }`}
            style={{
              top,
              height,
              left: `calc(${(col / cols) * 100}% + 2px)`,
              width: `calc(${100 / cols}% - 4px)`,
              background: tagBg(e.color),
              color: tagFg(e.color),
              borderColor: tagFg(e.color),
            }}
            title={`${e.title}\n${hhmm(e.start)}–${hhmm(e.end)}${e.location ? "\n" + e.location : ""}`}
          >
            <div className="flex items-center gap-1 font-semibold">
              {e.course && <Icon value={e.course.icon} size={11} />}
              <span className="truncate">{e.title}</span>
            </div>
            {height > 34 && (
              <div className="truncate opacity-80">
                {hhmm(e.start)}–{hhmm(e.end)}
              </div>
            )}
            {height > 50 && e.location && <div className="truncate opacity-80">{e.location}</div>}
          </button>
        );
      })}
      {isToday && now.getHours() >= firstHour && now.getHours() < firstHour + hours && (
        <div
          className="pointer-events-none absolute right-0 left-0 z-10 h-0.5 bg-[var(--st-todo)]"
          style={{ top: (minutesFromTop(now) / 60) * HOUR_PX }}
          aria-label="Now"
        >
          <span className="absolute -top-1 -left-1 h-2.5 w-2.5 rounded-full bg-[var(--st-todo)]" />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Typing in a class
// ---------------------------------------------------------------------

function ClassModal({ entry, onClose }: { entry: ClassEntry | null; onClose: () => void }) {
  const { profile, setProfile, courses, years } = useData();
  const [courseId, setCourseId] = useState(entry?.course_id ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [weekday, setWeekday] = useState(entry?.weekday ?? ((new Date().getDay() + 6) % 7) + 1);
  const [start, setStart] = useState(entry?.start ?? "08:30");
  const [end, setEnd] = useState(entry?.end ?? "10:30");
  const [location, setLocation] = useState(entry?.location ?? "");
  const [kind, setKind] = useState<ClassKind>(entry?.kind ?? "lecture");
  const course = courses.find((c) => c.id === courseId);
  const [color, setColor] = useState<TagColor>(entry?.color ?? course?.color ?? "blue");
  const list = profile?.timetable ?? [];

  const save = () => {
    if ((!courseId && !title.trim()) || end <= start) return;
    const row: ClassEntry = {
      id: entry?.id ?? uid(),
      title: title.trim(),
      course_id: courseId || null,
      weekday,
      start,
      end,
      location: location.trim(),
      kind,
      color,
    };
    setProfile({ timetable: entry ? list.map((c) => (c.id === entry.id ? row : c)) : [...list, row] });
    onClose();
  };

  return (
    <Modal title={entry ? "Edit class" : "Add class"} onClose={onClose} width={440}>
      <Field label="Course">
        <select
          className="input"
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            const c = courses.find((x) => x.id === e.target.value);
            if (c && !entry) setColor(c.color);
          }}
        >
          <option value="">Something else (type a name below)</option>
          {years.map((y) => (
            <optgroup key={y.id} label={y.name}>
              {courses
                .filter((c) => c.year_id === y.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label={courseId ? "Name (optional)" : "Name"}>
        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={course?.name ?? "e.g. Sports"}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ClassKind)}>
            {CLASS_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Day">
          <select className="input" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Until">
          <input type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Room (optional)">
        <input
          className="input"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="e.g. B.2.15"
        />
      </Field>
      <div className="mb-4">
        <span className="mb-1 block text-xs font-medium text-muted">Color</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      {end <= start && <p className="mb-3 text-sm text-[var(--st-todo-fg)]">The class has to end after it starts.</p>}
      <div className="flex items-center gap-2">
        {entry && (
          <button
            className="btn"
            onClick={() => {
              setProfile({ timetable: list.filter((c) => c.id !== entry.id) });
              onClose();
            }}
          >
            <Trash2 size={14} /> Delete
          </button>
        )}
        <span className="flex-1" />
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save}>
          {entry ? "Save" : "Add class"}
        </button>
      </div>
    </Modal>
  );
}

function EventModal({ event, onClose }: { event: TimetableEvent; onClose: () => void }) {
  const { profile } = useData();
  const feed = profile?.timetable_feeds?.find((f) => f.id === event.feedId);
  return (
    <Modal title={event.title} onClose={onClose} width={420}>
      <div className="space-y-2 text-sm">
        <p>
          {event.start.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          {!event.allDay && `, ${hhmm(event.start)}–${hhmm(event.end)}`}
        </p>
        {event.location && (
          <p className="flex items-center gap-1.5">
            <MapPin size={14} className="text-muted" /> {event.location}
          </p>
        )}
        {event.feedId ? (
          <CourseLink event={event} />
        ) : (
          event.course && (
            <p className="flex items-center gap-1.5">
              <Icon value={event.course.icon} size={14} /> {event.course.name}
            </p>
          )
        )}
        {event.description && <p className="whitespace-pre-wrap text-muted">{event.description}</p>}
        {feed && (
          <p className="text-xs text-muted">From the calendar link “{feed.name}”. Change it in that calendar.</p>
        )}
      </div>
    </Modal>
  );
}

/** Pick the course for an event from a calendar link. It's saved for the title, so every week and weekday follows. */
function CourseLink({ event }: { event: TimetableEvent }) {
  const { profile, setProfile, courses } = useData();
  const links = profile?.timetable_links ?? {};
  const key = linkKey(event.title);
  const value = key in links ? (links[key] ?? "none") : "auto";
  const set = (v: string) => {
    const next = { ...links };
    if (v === "auto") delete next[key];
    else next[key] = v === "none" ? null : v;
    setProfile({ timetable_links: next });
  };
  const auto = matchCourse(event.title, courses, Object.fromEntries(Object.entries(links).filter(([k]) => k !== key)));
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted">
        <Link2 size={12} /> Course
      </div>
      <div className="flex items-center gap-2">
        {event.course && <Icon value={event.course.icon} size={16} />}
        <select className="input py-1 text-sm" value={value} onChange={(e) => set(e.target.value)}>
          <option value="auto">Automatic: {auto.course ? auto.course.name : "no match"}</option>
          {[...courses]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          <option value="none">Not a course</option>
        </select>
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {value === "auto"
          ? "Found by comparing the title with your course names. Pick one to fix it."
          : `Applies to every “${event.title}” on your timetable, every week and every day. Similar titles follow too.`}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------
// Calendar links (TimeEdit, Google Calendar, Outlook, …)
// ---------------------------------------------------------------------

function FeedsModal({ onClose }: { onClose: () => void }) {
  const { profile, setProfile } = useData();
  const feeds = profile?.timetable_feeds ?? [];
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [color, setColor] = useState<TagColor>("blue");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = (next: TimetableFeed[]) => setProfile({ timetable_feeds: next });

  const add = async () => {
    const link = url.trim();
    if (!link) return;
    if (!/^(https?|webcals?):\/\//i.test(link)) {
      setMsg({ ok: false, text: "Paste the full link, starting with https:// or webcal://" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const n = await testFeed(link);
      const nice = name.trim() || (/timeedit/i.test(link) ? "TimeEdit" : "Calendar");
      save([...feeds, { id: uid(), name: nice, url: link, color }]);
      setMsg({ ok: true, text: `Added “${nice}” with ${n} classes in the coming months.` });
      setName("");
      setUrl("");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "That link didn't work." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Calendar links" onClose={onClose} width={520}>
      <p className="mb-3 text-sm text-muted">
        Paste a calendar link (iCal or .ics) and its classes show up on your timetable and stay up to date. In{" "}
        <b>TimeEdit</b>: open your schedule, click <i>Subscribe</i> and copy the link. Google Calendar and Outlook have
        a “secret address in iCal format” too.
      </p>

      {feeds.length > 0 && (
        <ul className="mb-4 divide-y divide-line rounded-md border border-line">
          {feeds.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: tagFg(f.color) }} />
              <span className={`min-w-0 flex-1 truncate ${f.hidden ? "text-muted line-through" : ""}`} title={f.url}>
                {f.name}
              </span>
              <button
                className="icon-btn"
                title={f.hidden ? "Show on the timetable" : "Hide from the timetable"}
                onClick={() => save(feeds.map((x) => (x.id === f.id ? { ...x, hidden: !x.hidden } : x)))}
              >
                {f.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                className="icon-btn"
                title="Remove"
                onClick={() => {
                  forgetFeed(f.url);
                  save(feeds.filter((x) => x.id !== f.id));
                }}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Field label="Link">
        <input
          className="input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://cloud.timeedit.net/…/ri….ics"
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
      </Field>
      <Field label="Name (optional)">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. TimeEdit" />
      </Field>
      <div className="mb-4">
        <span className="mb-1 block text-xs font-medium text-muted">
          Color (classes that match one of your courses use the course&apos;s color)
        </span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      {msg && (
        <p className="mb-3 text-sm" style={{ color: msg.ok ? "var(--st-ready-fg)" : "var(--st-todo-fg)" }}>
          {msg.text}
        </p>
      )}
      <div className="flex items-center gap-2">
        <p className="flex-1 text-xs text-muted">
          <Link2 size={11} className="mr-1 inline" />
          The link is saved in your account and only used to load your timetable.
        </p>
        <button className="btn btn-primary" onClick={add} disabled={busy || !url.trim()}>
          {busy ? "Checking…" : "Add link"}
        </button>
      </div>
    </Modal>
  );
}
