"use client";

import { WidgetTitle } from "./WidgetTitle";
import { useDragSensors } from "@/components/dragSensors";
import { createContext, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  closestCenter,
  pointerWithin,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ListTodo,
  Users,
  UsersRound,
  CheckSquare,
  Clock,
  CloudSun,
  Code2,
  Flame,
  GripVertical,
  BookOpen,
  Headphones,
  ListChecks,
  PanelsTopLeft,
  Image as ImageIcon,
  Images,
  Link2,
  NotebookPen,
  Plus,
  Music,
  Quote,
  Radio,
  Settings2,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  Watch,
  X,
  Gauge,
  GlassWater,
} from "lucide-react";
import { useData } from "@/lib/data";
import { uid } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import { shrinkImage } from "@/lib/image";
import {
  isFocusZone,
  type ChecklistItem,
  type LinkAlign,
  type LinkItem,
  type Widget,
  type WidgetConfigs,
  type WidgetType,
  type WidgetZone,
} from "@/lib/types";
import { HabitsEditor, HabitsWidget } from "./HabitWidget";
import { ReadingEditor, ReadingWidget } from "./LifeWidgets";
import { WaterEditor, WaterWidget } from "./WaterWidget";
import { AmbientWidget } from "../focus/Ambient";
import { LofiWidget } from "../focus/Lofi";
import { StudyingEditor, StudyingWidget } from "../social/StudyingNow";
import { ClassesWidget } from "./ClassesWidget";
import { CoursesWidget } from "./CoursesWidget";
import {
  CountEditor,
  ExamsWidget,
  FriendsWidget,
  PanicEditor,
  PanicWidget,
  TodayPlanEditor,
  TodayPlanWidget,
} from "./ExamWidgets";
import { SortableList } from "../Sortable";
import { Field, InlineEdit, MenuItem, Modal, Popover } from "../ui";
import { IconPicker } from "../IconPicker";
import { Icon } from "../Icon";
import { CountdownEditor, CountdownView, countdownTarget } from "./Countdown";
import { ProgressChart } from "./ProgressChart";
import {
  GoalEditor,
  GoalWidget,
  PomodoroEditor,
  PomodoroWidget,
  StreakEditor,
  StreakWidget,
  WeeklyEditor,
  WeeklyWidget,
} from "./FocusWidgets";
import {
  ClockEditor,
  ClockWidget,
  EmbedEditor,
  EmbedWidget,
  SpotifyEditor,
  SpotifyWidget,
  NotesWidget,
  QuoteEditor,
  QuoteWidget,
  SlideshowEditor,
  SlideshowWidget,
  TimelineEditor,
  TimelineWidget,
  WeatherEditor,
  WeatherWidget,
} from "./InfoWidgets";
import { t } from "@/lib/i18n";

const WIDGET_TYPES: {
  type: WidgetType;
  label: string;
  icon: React.ElementType;
  hint: string;
  /** Presets: a ready-made version of a widget, with its own menu entry and starting settings. */
  id?: string;
  config?: Record<string, unknown>;
}[] = [
  {
    type: "image",
    label: t("Image"),
    icon: ImageIcon,
    hint: t("A photo or picture"),
  },
  {
    type: "countdown",
    label: t("Countdown"),
    icon: Clock,
    hint: t("Weeks and days to the semester's end or an exam"),
  },
  {
    type: "links",
    label: t("Link buttons"),
    icon: Link2,
    hint: t("Quick links to other sites"),
  },
  {
    type: "progress",
    label: t("Progress chart"),
    icon: BarChart3,
    hint: t("Chapters per course"),
  },
  {
    type: "courses",
    label: t("Courses"),
    icon: BookOpen,
    hint: t("Your progress, and start on a chapter"),
  },
  {
    type: "checklist",
    label: t("Checklist"),
    icon: CheckSquare,
    hint: t("A small to-do list"),
  },
  {
    type: "pomodoro",
    label: t("Focus timer"),
    icon: Timer,
    hint: t("Pomodoro or stopwatch, logs study time"),
  },
  {
    type: "streak",
    label: t("Study streak"),
    icon: Flame,
    hint: t("Days in a row you studied"),
  },
  {
    type: "weekly",
    label: t("Study time"),
    icon: TrendingUp,
    hint: t("Minutes per course this week"),
  },
  {
    type: "goal",
    label: t("Daily goal"),
    icon: Target,
    hint: t("A ring that fills up"),
  },
  {
    type: "notes",
    label: t("Quick notes"),
    icon: NotebookPen,
    hint: t("A scratchpad that saves itself"),
  },
  {
    type: "quote",
    label: t("Quote or tip"),
    icon: Quote,
    hint: t("Something new every day"),
  },
  {
    type: "timeline",
    label: t("Timeline"),
    icon: CalendarRange,
    hint: t("Upcoming deadlines as dots"),
  },
  {
    type: "slideshow",
    label: t("Photo slideshow"),
    icon: Images,
    hint: t("Up to 5 rotating photos"),
  },
  { type: "clock", label: t("Clock"), icon: Watch, hint: t("Time and date") },
  {
    type: "weather",
    label: t("Weather"),
    icon: CloudSun,
    hint: t("Now and the next days"),
  },
  {
    type: "embed",
    label: t("Embed"),
    icon: Code2,
    hint: t("Spotify, YouTube, a calendar…"),
  },
  {
    id: "lofi-video",
    type: "embed",
    label: t("Lofi stream"),
    icon: Music,
    hint: t("The lofi hip hop live stream, ready to play"),
    config: { url: "https://www.youtube-nocookie.com/embed/rFZHOHl-L8A", height: 190 },
  },
  {
    type: "habits",
    label: t("Habit tracker"),
    icon: ListChecks,
    hint: t("Tick off habits and see your stats"),
  },
  {
    type: "water",
    label: t("Water"),
    icon: GlassWater,
    hint: t("Count your glasses, with reminders while you study"),
  },
  {
    type: "reading",
    label: t("Reading"),
    icon: BookOpen,
    hint: t("Your book and current page"),
  },
  {
    type: "ambient",
    label: t("Focus sounds"),
    icon: Headphones,
    hint: t("Rain, waves, fire, noise"),
  },
  {
    type: "lofi",
    label: t("Lofi radio"),
    icon: Radio,
    hint: t("Live lofi beats, a new station any time"),
  },
  {
    type: "spotify",
    label: "Spotify",
    icon: Music,
    hint: t("A playlist, album or song, keeps playing on every page"),
  },
  {
    type: "todayplan",
    label: t("Today's plan"),
    icon: ListTodo,
    hint: t("Your My Day list for today"),
  },
  {
    type: "exams",
    label: t("Next exams"),
    icon: CalendarClock,
    hint: t("Upcoming exams and days left"),
  },
  {
    type: "panic",
    label: t("Panic meter"),
    icon: Gauge,
    hint: t("Chapters left against days left per exam"),
  },
  {
    type: "friends",
    label: t("Friends"),
    icon: Users,
    hint: t("Who is studying and the week ranking"),
  },
  {
    type: "studying",
    label: t("Studying now"),
    icon: UsersRound,
    hint: t("Friends studying right now, and for how long"),
  },
  {
    type: "classes",
    label: t("Today's classes"),
    icon: CalendarDays,
    hint: t("Your timetable for today"),
  },
];

const ZONE_LABEL: Record<WidgetZone, string> = {
  right: t("Right sidebar"),
  left: t("Left sidebar"),
  top: t("Top bar"),
  bottom: t("Bottom bar"),
  day: t("My Day sidebar"),
  focustop: t("Focus mode"),
  focus: t("Focus mode"),
};

/** The zone a widget really shows in: zones that are turned off fall back to the right sidebar. */
export function useZoneOf() {
  const { profile } = useData();
  return (w: Widget): WidgetZone => {
    const z = w.zone ?? "right";
    if (z === "left" && !profile?.left_bar) return "right";
    if (z === "top" && !profile?.top_bar) return "right";
    if (z === "bottom" && !profile?.bottom_bar) return "right";
    // My Day widgets only show on My Day (and stay hidden while it uses another sidebar).
    return z;
  };
}

const DragCtx = createContext<{ dragging: string | null }>({ dragging: null });

/**
 * Wraps every widget area on the dashboard so a widget can be dragged
 * within its sidebar or bar, or over to another one.
 */
export function WidgetBoard({ children }: { children: React.ReactNode }) {
  const { widgets, reorder, update } = useData();
  const zoneOf = useZoneOf();
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useDragSensors(4, sortableKeyboardCoordinates);

  // Find the area under the pointer, then the closest widget inside it.
  const collision: CollisionDetection = (args) => {
    const zones = args.droppableContainers.filter((c) => String(c.id).startsWith("zone:"));
    const hit = pointerWithin({ ...args, droppableContainers: zones })[0];
    if (!hit) return closestCenter({ ...args, droppableContainers: zones });
    const zone = String(hit.id).slice(5);
    const items = args.droppableContainers.filter((c) => c.data.current?.zone === zone);
    return items.length ? closestCenter({ ...args, droppableContainers: items }) : [hit];
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const active = widgets.find((w) => w.id === e.active.id);
    if (!active || !e.over) return;
    const overId = String(e.over.id);
    const overWidget = widgets.find((w) => w.id === overId);
    const target: WidgetZone = overId.startsWith("zone:") ? (overId.slice(5) as WidgetZone) : zoneOf(overWidget!);
    const from = zoneOf(active);
    const ids = widgets.filter((w) => zoneOf(w) === target).map((w) => w.id);
    if (from === target) {
      if (!overWidget || overWidget.id === active.id) return;
      reorder("widgets", arrayMove(ids, ids.indexOf(active.id), ids.indexOf(overWidget.id)));
    } else {
      const at = overWidget ? ids.indexOf(overWidget.id) : ids.length;
      ids.splice(at, 0, active.id);
      update("widgets", active.id, { zone: target });
      reorder("widgets", ids);
    }
  };

  const activeWidget = widgets.find((w) => w.id === dragging);
  return (
    <DragCtx.Provider value={{ dragging }}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={(e) => setDragging(String(e.active.id))}
        onDragCancel={() => setDragging(null)}
        onDragEnd={onDragEnd}
      >
        {children}
        <DragOverlay dropAnimation={null}>
          {activeWidget && (
            <div className="pointer-events-none max-h-80 w-[320px] overflow-hidden rounded-xl opacity-90 shadow-2xl">
              <WidgetBody widget={activeWidget} onEdit={() => {}} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </DragCtx.Provider>
  );
}

/** One widget area: a sidebar (widgets stacked) or a bar (widgets side by side). */
export function WidgetZone({ zone }: { zone: WidgetZone }) {
  const { widgets, addWidget } = useData();
  const zoneOf = useZoneOf();
  const { dragging } = useContext(DragCtx);
  const { setNodeRef, isOver } = useDroppable({ id: `zone:${zone}` });
  const items = widgets.filter((w) => zoneOf(w) === zone);
  const bar = zone === "top" || zone === "bottom";

  // Nothing above the timeline: it takes no room. While you drag a widget, a drop area lies over the timeline's top.
  if (zone === "focustop" && items.length === 0)
    return (
      <div className="relative z-10 -mb-6 h-0">
        <div
          ref={setNodeRef}
          className={`pointer-events-none absolute inset-x-0 top-0 flex h-16 items-center justify-center rounded-xl border border-dashed bg-surface text-sm text-muted ${
            dragging ? "" : "invisible"
          } ${isOver ? "border-accent" : "border-line"}`}
        >
          {t("Drop here to put it above the timeline")}
        </div>
      </div>
    );

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl transition-colors ${dragging ? "outline-2 outline-offset-4 outline-dashed outline-[var(--line)]" : ""} ${
        isOver ? "bg-hover/60 outline-[var(--accent)]" : ""
      }`}
    >
      <SortableContext
        items={items.map((w) => w.id)}
        strategy={bar ? rectSortingStrategy : verticalListSortingStrategy}
      >
        <div className={bar ? "flex flex-wrap items-start gap-4" : "flex flex-col gap-4"}>
          {items.map((w) => (
            <SortableWidget key={w.id} widget={w} bar={bar} />
          ))}
          {items.length === 0 && zone !== "right" && zone !== "day" && zone !== "focus" && (
            <div className="flex min-h-20 flex-1 items-center justify-center rounded-xl border border-dashed border-line px-4 text-center text-sm text-muted">
              {t("{v}: drag widgets here or add one", { v: ZONE_LABEL[zone] })}
            </div>
          )}
          {zone !== "focustop" && (
            <AddWidgetButton
              bar={bar}
              focus={zone === "focus"}
              onAdd={(type, preset) =>
                addWidget(
                  type,
                  (preset ??
                    (type === "countdown"
                      ? { useTerm: true }
                      : // Focus mode starts with the Spotify you already set up elsewhere, and all water widgets are the same one.
                        ((type === "water" || (zone === "focus" && type === "spotify")) &&
                          widgets.find((w) => w.type === type)?.config) ||
                        {})) as never,
                  zone === "right" ? {} : { zone },
                )
              }
            />
          )}
        </div>
      </SortableContext>
    </div>
  );
}

/** The Add widget menu, grouped so all widgets are easy to scan, with a search box. Entries are a type or a preset id. */
const WIDGET_GROUPS: { label: string; types: string[] }[] = [
  {
    label: t("Plan & progress"),
    types: ["todayplan", "classes", "exams", "panic", "courses", "progress", "timeline", "countdown"],
  },
  {
    label: t("Focus & friends"),
    types: ["pomodoro", "goal", "streak", "weekly", "ambient", "lofi", "lofi-video", "spotify", "friends", "studying"],
  },
  { label: t("Personal"), types: ["checklist", "notes", "habits", "water", "reading", "quote"] },
  { label: t("Pictures & web"), types: ["image", "slideshow", "links", "embed", "weather", "clock"] },
];

function AddWidgetButton({
  bar,
  focus = false,
  onAdd,
}: {
  bar: boolean;
  /** In focus mode: a quiet button, and no focus timer (that's what the whole screen is). */
  focus?: boolean;
  onAdd: (t: WidgetType, preset?: Record<string, unknown>) => void;
}) {
  const { widgets } = useData();
  const [q, setQ] = useState("");
  const used = new Set(widgets.filter((w) => !focus || isFocusZone(w.zone)).map((w) => w.type));
  const query = q.trim().toLowerCase();
  const match = (t: (typeof WIDGET_TYPES)[number]) =>
    !query || t.label.toLowerCase().includes(query) || t.hint.toLowerCase().includes(query);
  return (
    <Popover
      width={480}
      align="right"
      className={bar ? "self-stretch" : ""}
      trigger={({ toggle }) => (
        <button
          className={
            focus
              ? "flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted hover:bg-hover hover:text-text"
              : `btn justify-center border-dashed text-muted ${bar ? "h-full min-h-10 px-4" : "w-full"}`
          }
          onClick={() => {
            setQ("");
            toggle();
          }}
          title={t("Add widget")}
          data-tour={focus ? undefined : "add-widget"}
        >
          <Plus size={14} /> {bar ? "" : t("Add widget")}
        </button>
      )}
    >
      {(close) => {
        const add = (entry: (typeof WIDGET_TYPES)[number]) => {
          onAdd(entry.type, entry.config);
          close();
        };
        const groups = WIDGET_GROUPS.map((g) => ({
          ...g,
          items: g.types
            .map((t) => WIDGET_TYPES.find((x) => (x.id ?? x.type) === t)!)
            .filter((x) => match(x) && !(focus && x.type === "pomodoro")),
        })).filter((g) => g.items.length);
        // Enter adds the best match: a widget whose name matches beats one whose description does.
        const all = groups.flatMap((g) => g.items);
        const first =
          all.find((t) => t.label.toLowerCase().startsWith(query)) ??
          all.find((t) => t.label.toLowerCase().includes(query)) ??
          all[0];
        return (
          <div>
            <div className="sticky -top-1 z-10 -mx-1 -mt-1 bg-surface p-1">
              <input
                autoFocus
                className="input"
                placeholder={t("Search widgets…")}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && first && add(first)}
              />
            </div>
            {groups.length === 0 && (
              <p className="px-2 py-3 text-sm text-muted">{t("No widget matches “{q}”.", { q: q })}</p>
            )}
            {groups.map((g) => (
              <div key={g.label} className="mt-1">
                <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {g.label}
                </div>
                <div className="grid grid-cols-2 gap-0.5">
                  {g.items.map((entry) => {
                    const { type, label, icon: Icon, hint } = entry;
                    return (
                      <MenuItem key={entry.id ?? type} onClick={() => add(entry)}>
                        <Icon size={16} className="shrink-0 text-muted" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate">{label}</span>
                            {used.has(type) && !entry.id && (
                              <span
                                className="shrink-0 rounded bg-hover px-1 text-[10px] text-muted"
                                title={t("You already have this widget")}
                              >
                                {t("added")}
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-xs text-muted">{hint}</span>
                        </span>
                      </MenuItem>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        );
      }}
    </Popover>
  );
}

function SortableWidget({ widget, bar }: { widget: Widget; bar: boolean }) {
  const zoneOf = useZoneOf();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
    data: { zone: zoneOf(widget) },
  });
  const handle = (
    <button
      type="button"
      className="cursor-grab touch-none text-muted opacity-60 hover:opacity-100"
      aria-label={t("Drag to move")}
      title={t("Drag to move")}
      {...attributes}
      {...listeners}
    >
      <GripVertical size={14} />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // Focusable, so on a phone a tap on the widget brings up its buttons (there is no hover there).
      tabIndex={-1}
      className={`widget-item group relative outline-none ${bar ? "max-w-full shrink-0" : ""} ${isDragging ? "opacity-40" : ""}`}
    >
      <WidgetFrame widget={widget} handle={handle} bar={bar} />
    </div>
  );
}

function WidgetFrame({ widget, handle, bar }: { widget: Widget; handle: React.ReactNode; bar: boolean }) {
  const { remove, update, profile } = useData();
  const zoneOf = useZoneOf();
  const [editing, setEditing] = useState(false);
  const [size, setSize] = useState<{ w?: number; h?: number } | null>(null);
  const def = WIDGET_TYPES.find((t) => t.type === widget.type)!;
  // Image widgets wrap their picture: the corner sizes the image and the widget follows it, so there is
  // never empty space or a cropped picture. In a sidebar the size is a share of the column; in a bar, pixels.
  const img = widget.type === "image" ? (widget.config as WidgetConfigs["image"]) : null;
  const fitted = !!(img && (img.dataUrl || img.url));
  const [imgPct, setImgPct] = useState<number | null>(null);
  const pct = imgPct ?? img?.width ?? 100;
  const imgAlign = img?.align ?? "center";
  const freeSize = widget.type === "embed" || widget.type === "spotify";
  // In focus mode the players lie over the screen, so their buttons and corner get a strip of their own around it.
  // The compact Spotify account widget is no such player (the site draws it), and it's there to save space.
  const spotify = widget.type === "spotify" ? (widget.config as WidgetConfigs["spotify"]) : null;
  const slim = spotify?.source === "account" && !!spotify.compact;
  const lined = isFocusZone(widget.zone) && freeSize && !slim;
  // An embed draws its own height (exactly what you set); other widgets get it as a minimum.
  const h = fitted || freeSize ? undefined : (size?.h ?? widget.h);
  const w = bar
    ? (size?.w ?? widget.w ?? (fitted ? 260 : 320))
    : fitted
      ? `${pct}%`
      : freeSize
        ? (size?.w ?? widget.w ?? undefined)
        : undefined;
  const zones: WidgetZone[] = [
    "right",
    ...(profile?.left_bar ? (["left"] as const) : []),
    ...(profile?.top_bar ? (["top"] as const) : []),
    ...(profile?.bottom_bar ? (["bottom"] as const) : []),
    ...(profile?.day_sidebar === "own" ? (["day"] as const) : []),
  ];
  // A right-aligned image in a sidebar grows to the left, so its handle sits in the bottom-left corner.
  const handleLeft = fitted && !bar && imgAlign === "right";

  // Image widgets: drag the corner to scale the picture (and with it the widget).
  const startImageResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const frame = e.currentTarget.parentElement as HTMLElement;
    const column = (frame.parentElement as HTMLElement).getBoundingClientRect().width;
    const rect = frame.getBoundingClientRect();
    const aspect = rect.width / Math.max(1, rect.height);
    const startX = e.clientX;
    const startY = e.clientY;
    // Centered images grow on both sides, so a drag moves twice as much.
    const factor = !bar && imgAlign === "center" ? 2 : 1;
    const dir = handleLeft ? -1 : 1;
    let last: number | null = null;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * dir;
      const dy = (ev.clientY - startY) * aspect;
      // Follow whichever direction you drag furthest, keeping the picture's shape.
      const d = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      const px = rect.width + d * factor;
      if (bar) {
        last = Math.round(Math.max(80, Math.min(1000, px)));
        setSize({ w: last });
      } else {
        last = Math.round(Math.min(100, Math.max(15, (px / column) * 100)));
        setImgPct(last);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (last !== null) {
        if (bar) update("widgets", widget.id, { w: last, h: null } as unknown as Partial<Widget>);
        else update("widgets", widget.id, { h: null, config: { ...img, width: last } } as unknown as Partial<Widget>);
      }
      setSize(null);
      setImgPct(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Embeds and Spotify size freely: drag the corner for any width and height, in every zone. An embed is
  // exactly the size you drag it to (smaller too); the frame never grows wider than its column.
  const free = freeSize;
  const exact = freeSize;

  // Drag the corner to resize. Double-click it to go back to the natural size.
  const startResize = (e: React.PointerEvent) => {
    if (fitted) return startImageResize(e);
    e.preventDefault();
    // Keep getting the pointer while it passes over an embedded page or video (iframes swallow it otherwise).
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const frame = e.currentTarget.parentElement as HTMLElement;
    const box = frame.querySelector("[data-widget-body]") as HTMLElement;
    const inner = exact ? (box.querySelector("[data-embed-frame]") as HTMLElement | null) : null;
    const column = (frame.parentElement ?? frame).getBoundingClientRect().width;
    const startX = e.clientX;
    const startY = e.clientY;
    const startH = (inner ?? box).offsetHeight;
    const startW = box.offsetWidth;
    const maxW = bar ? 1000 : Math.max(160, column);
    let last: { w?: number; h?: number } = {};
    const move = (ev: PointerEvent) => {
      const wantW = Math.round(Math.max(free ? 160 : 200, Math.min(maxW, startW + ev.clientX - startX)));
      let h = Math.round(Math.max(free ? 60 : 80, Math.min(1200, startH + ev.clientY - startY)));
      // Hold Shift on an embed to keep a video's 16:9 shape.
      if (exact && ev.shiftKey) h = Math.round(Math.max(60, Math.min(1200, (wantW * 9) / 16)));
      last = { h, w: bar || free ? wantW : undefined };
      setSize(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!last.h) return setSize(null);
      // Save what it actually became: a widget that can't shrink further keeps its content height.
      if (!exact) last.h = Math.max(last.h, box.offsetHeight);
      // In a sidebar, dragged out to the full column means "full width" (so it follows the column).
      const w = !bar && last.w !== undefined && last.w >= column - 2 ? null : (last.w ?? null);
      if (exact) {
        const cfg = widget.config as WidgetConfigs["embed"];
        update("widgets", widget.id, {
          h: last.h,
          w,
          config: { ...cfg, height: undefined },
        } as unknown as Partial<Widget>);
      } else if (free) update("widgets", widget.id, { h: last.h, w } as unknown as Partial<Widget>);
      else update("widgets", widget.id, bar ? { h: last.h, w: last.w } : { h: last.h });
      setSize(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const resetSize = () =>
    update("widgets", widget.id, {
      h: null,
      w: null,
      ...(fitted ? { config: { ...img, width: 100 } } : {}),
      ...(exact ? { config: { ...widget.config, height: undefined } } : {}),
    } as unknown as Partial<Widget>);

  // A widget type that no longer exists (like the removed Spotify widget) shows nothing.
  if (!def) return null;
  // From focus mode it opens on the page itself: a Spotify or video player sits above the focus screen.
  const editor = (
    <Modal title={t("Edit {toLowerCase}", { toLowerCase: def.label.toLowerCase() })} onClose={() => setEditing(false)}>
      <WidgetEditor widget={widget} onDone={() => setEditing(false)} />
    </Modal>
  );
  return (
    <div
      className={`relative ${lined ? "pt-7 pb-3" : ""}`}
      style={{
        width: w,
        ...(freeSize ? { maxWidth: "100%" } : {}),
        ...(fitted && !bar && imgAlign !== "left" ? { marginLeft: "auto" } : {}),
        ...(fitted && !bar && imgAlign === "center" ? { marginRight: "auto" } : {}),
      }}
    >
      {lined && <div className="absolute top-1 left-1 text-sm font-semibold">{def.label}</div>}
      <div
        className={`widget-tools absolute right-1 z-10 flex items-center gap-0.5 rounded-md border border-line bg-surface px-1 py-0.5 opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${lined ? "-top-0.5" : "-top-3"}`}
      >
        {handle}
        {zones.length > 1 && !isFocusZone(widget.zone) && (
          <Popover
            width={170}
            align="right"
            trigger={({ toggle }) => (
              <button className="icon-btn" title={t("Move to…")} onClick={toggle}>
                <PanelsTopLeft size={14} />
              </button>
            )}
          >
            {(close) =>
              zones.map((z) => (
                <MenuItem
                  key={z}
                  active={zoneOf(widget) === z}
                  onClick={() => {
                    update("widgets", widget.id, { zone: z });
                    close();
                  }}
                >
                  {ZONE_LABEL[z]}
                </MenuItem>
              ))
            }
          </Popover>
        )}
        <button className="icon-btn" title={t("Edit widget")} onClick={() => setEditing(true)}>
          <Settings2 size={14} />
        </button>
        <button
          className="icon-btn"
          title={t("Remove widget")}
          // No "are you sure?": the message that follows has an Undo (or press Ctrl+Z).
          onClick={() => remove("widgets", widget.id)}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div
        data-widget-body
        // Widgets can be made taller, but never shorter than what they show, so they never need a
        // scrollbar. Images have no height of their own: the widget is exactly as tall as the picture.
        style={h ? { minHeight: h } : undefined}
        className={h ? "flex flex-col rounded-xl [&>*]:flex-1" : ""}
      >
        <WidgetBody widget={widget} onEdit={() => setEditing(true)} liveH={size?.h} />
      </div>
      <div
        onPointerDown={startResize}
        onDoubleClick={resetSize}
        title={
          fitted
            ? t("Drag to resize the image · double-click to reset")
            : freeSize
              ? t("Drag to any size (hold Shift for 16:9) · double-click to reset")
              : t("Drag to resize · double-click to reset")
        }
        className={`widget-resize absolute -bottom-1 z-10 h-4 w-4 touch-none opacity-0 transition-opacity group-hover:opacity-100 ${
          handleLeft
            ? "-left-1 cursor-nesw-resize"
            : `-right-1 ${bar || fitted || freeSize ? "cursor-nwse-resize" : "cursor-ns-resize"}`
        } ${size || imgPct !== null ? "opacity-100" : ""}`}
      >
        <svg viewBox="0 0 10 10" className={`h-full w-full text-muted ${handleLeft ? "-scale-x-100" : ""}`}>
          <path d="M9 3 L3 9 M9 6 L6 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </div>
      {size && freeSize && (
        <div className="pointer-events-none absolute right-4 bottom-3 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white tabular-nums">
          {t("{v}{h} px", { v: size.w ? `${size.w} × ` : "", h: size.h })}
        </div>
      )}
      {editing && (isFocusZone(widget.zone) ? createPortal(editor, document.body) : editor)}
    </div>
  );
}

function useConfig<T extends WidgetType>(widget: Widget) {
  const { update } = useData();
  const config = widget.config as WidgetConfigs[T];
  const set = (patch: Partial<WidgetConfigs[T]>) =>
    update("widgets", widget.id, {
      config: { ...config, ...patch },
    } as Partial<Widget>);
  return [config, set] as const;
}

// ------------------------------------------------------------------
// Widget bodies
// ------------------------------------------------------------------

function WidgetBody({ widget, onEdit, liveH }: { widget: Widget; onEdit: () => void; liveH?: number }) {
  switch (widget.type) {
    case "image":
      return <ImageWidget widget={widget} onEdit={onEdit} />;
    case "countdown":
      return <CountdownWidget widget={widget} onEdit={onEdit} />;
    case "links":
      return <LinksWidget widget={widget} onEdit={onEdit} />;
    case "progress":
      return <ProgressWidget widget={widget} />;
    case "checklist":
      return <ChecklistWidget widget={widget} />;
    case "pomodoro":
      return <PomodoroWidget />;
    case "streak":
      return <StreakWidget widget={widget} />;
    case "weekly":
      return <WeeklyWidget widget={widget} />;
    case "goal":
      return <GoalWidget widget={widget} />;
    case "notes":
      return <NotesWidget widget={widget} />;
    case "quote":
      return <QuoteWidget widget={widget} />;
    case "timeline":
      return <TimelineWidget widget={widget} />;
    case "slideshow":
      return <SlideshowWidget widget={widget} onEdit={onEdit} />;
    case "clock":
      return <ClockWidget widget={widget} />;
    case "weather":
      return <WeatherWidget widget={widget} onEdit={onEdit} />;
    case "embed":
      return <EmbedWidget widget={widget} onEdit={onEdit} liveH={liveH} />;
    case "spotify":
      return <SpotifyWidget widget={widget} onEdit={onEdit} liveH={liveH} />;
    case "habits":
      return <HabitsWidget widget={widget} onEdit={onEdit} />;
    case "water":
      return <WaterWidget />;
    case "reading":
      return <ReadingWidget widget={widget} onEdit={onEdit} />;
    case "ambient":
      return <AmbientWidget widget={widget} />;
    case "lofi":
      return <LofiWidget widget={widget} />;
    case "todayplan":
      return <TodayPlanWidget widget={widget} />;
    case "exams":
      return <ExamsWidget widget={widget} />;
    case "panic":
      return <PanicWidget widget={widget} onEdit={onEdit} />;
    case "friends":
      return <FriendsWidget widget={widget} />;
    case "studying":
      return <StudyingWidget widget={widget} />;
    case "classes":
      return <ClassesWidget widget={widget} />;
    case "courses":
      return <CoursesWidget widget={widget} />;
  }
}

function ImageWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const [cfg] = useConfig<"image">(widget);
  const src = cfg.dataUrl || cfg.url || null;
  if (!src) {
    return (
      <button onClick={onEdit} className="card flex h-40 w-full items-center justify-center text-sm text-muted">
        <ImageIcon size={16} className="mr-2" /> {t("Add an image")}
      </button>
    );
  }
  // The widget frame sizes itself to the picture, so the picture simply fills it.
  return cfg.rotate ? (
    <div className="py-3">
      <div
        className={`rotate-[-4deg] bg-white p-3 shadow-lg ${
          cfg.thick === "left" ? "pl-10" : cfg.thick === "right" ? "pr-10" : "pb-10"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="block w-full" draggable={false} />
      </div>
    </div>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="block w-full rounded-xl" draggable={false} />
  );
}

function CountdownWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const { activeTerm, exams, courses, today } = useData();
  const cfg = widget.config as WidgetConfigs["countdown"];
  const target = countdownTarget(cfg);
  if (target === "exam") {
    const exam = cfg.examId
      ? exams.find((e) => e.id === cfg.examId && e.date >= today)
      : exams.find((e) => e.date >= today);
    if (!exam) {
      return (
        <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
          <Clock size={18} className="mx-auto mb-2" />
          {exams.some((e) => e.date >= today)
            ? t("That exam is over. Pick another one, or count down to the next exam.")
            : t("No upcoming exams. Add one on the Exams tab, or count down to the semester.")}
        </button>
      );
    }
    const name = exam.title || courses.find((c) => c.id === exam.course_id)?.name || t("Exam");
    // The bar runs from the start of the semester (or six weeks before) to the exam itself.
    const ts = activeTerm?.start_date;
    const start = ts && ts < exam.date && daysBetween(ts, exam.date) <= 200 ? ts : addDays(exam.date, -42);
    return <CountdownView title={cfg.title || name} start={start} end={exam.date} cfg={cfg} />;
  }
  const useTerm = target === "term";
  const start = useTerm ? activeTerm?.start_date : cfg.start;
  const end = useTerm ? activeTerm?.end_date : cfg.end;
  if (!start || !end) {
    return (
      <button onClick={onEdit} className="card w-full p-5 text-center text-sm text-muted">
        <Clock size={18} className="mx-auto mb-2" />
        {useTerm
          ? t("Set start and end dates for {v} on the Courses page, or pick custom dates.", {
              v: activeTerm?.name ?? t("the semester"),
            })
          : t("Pick a start and end date.")}
      </button>
    );
  }
  return <CountdownView title={cfg.title} start={start} end={end} cfg={cfg} />;
}

const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + "T12:00").getTime() - new Date(a + "T12:00").getTime()) / 86400000);

function LinksWidget({ widget, onEdit }: { widget: Widget; onEdit: () => void }) {
  const cfg = widget.config as WidgetConfigs["links"];
  const items = cfg.items ?? [];
  const align = cfg.align ?? "fill";
  return (
    <div className="card p-3">
      {cfg.title && <h3 className="mb-2 px-1 text-sm font-semibold">{cfg.title}</h3>}
      {items.length === 0 ? (
        <button onClick={onEdit} className="w-full py-3 text-sm text-muted">
          <Link2 size={15} className="mr-1 inline" /> {t("Add your first link")}
        </button>
      ) : (
        <div className="flex flex-wrap gap-1.5" style={{ justifyContent: JUSTIFY[align] }}>
          {items.map((l) => (
            <a
              key={l.id}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              title={l.url}
              className="btn min-w-0 justify-center py-1.5 text-sm"
              style={{
                // At most 3 per row; long labels take more room and wrap to their own row.
                minWidth: "calc((100% - 3 * 6px) / 4 + 1px)",
                maxWidth: "100%",
                flexGrow: align === "fill" ? 1 : 0,
              }}
            >
              <Icon value={l.icon} size={15} />
              <span className="truncate">{l.label}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

const JUSTIFY: Record<LinkAlign, string> = {
  fill: "flex-start",
  left: "flex-start",
  center: "center",
  right: "flex-end",
};
const ALIGN_LABELS: { id: LinkAlign; label: string }[] = [
  { id: "fill", label: t("Fill") },
  { id: "left", label: t("Left") },
  { id: "center", label: t("Center") },
  { id: "right", label: t("Right") },
];

function ProgressWidget({ widget }: { widget: Widget }) {
  const { activeTerm, coursesForTerm, chapters, lessons } = useData();
  const cfg = widget.config as WidgetConfigs["progress"];
  return (
    <div className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{cfg.title || t("Progress")}</h3>
      <ProgressChart
        courses={coursesForTerm(activeTerm)}
        chapters={chapters}
        lessons={lessons}
        show={cfg.show ?? "chapters"}
      />
    </div>
  );
}

function ChecklistWidget({ widget }: { widget: Widget }) {
  const { today } = useData();
  const [cfg, set] = useConfig<"checklist">(widget);
  const items = cfg.items ?? [];
  const [draft, setDraft] = useState("");
  const setItems = (next: ChecklistItem[]) => set({ items: next });
  // A daily routine: everything is unticked again on a new day (one save, the first time you see it).
  const stale = !!cfg.resetDaily && cfg.resetOn !== today;
  useEffect(() => {
    if (stale) set({ resetOn: today, items: items.map((i) => (i.done ? { ...i, done: false } : i)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, today]);
  const shown = (stale ? items.map((i) => ({ ...i, done: false })) : items).filter((i) => !(cfg.hideDone && i.done));
  const doneCount = items.filter((i) => i.done).length;

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="text-sm font-semibold">{cfg.title || t("Checklist")}</h3>
        {items.length > 0 && (
          <span className="ml-auto text-xs tabular-nums text-muted">
            {stale ? 0 : doneCount}/{items.length}
            {cfg.resetDaily && t(" · today")}
          </span>
        )}
      </div>
      {shown.map((it) => (
        <div key={it.id} className="group/item flex items-center gap-2 py-0.5 text-sm">
          <input
            type="checkbox"
            checked={it.done}
            onChange={() => setItems(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          {/* Click the text to change it (Enter saves, Esc cancels). */}
          <span className="min-w-0 flex-1" title={t("Click to edit")}>
            <InlineEdit
              value={it.text}
              onSave={(text) => setItems(items.map((x) => (x.id === it.id ? { ...x, text } : x)))}
              className={`block ${it.done ? "text-muted line-through" : ""}`}
            />
          </span>
          <button
            className="icon-btn opacity-0 group-hover/item:opacity-100"
            onClick={() => setItems(items.filter((x) => x.id !== it.id))}
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <input
        className="mt-1 w-full bg-transparent text-sm outline-none placeholder:text-muted"
        placeholder={t("+ Add item")}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            setItems([...items, { id: uid(), text: draft.trim(), done: false }]);
            setDraft("");
          }
        }}
      />
      {!cfg.resetDaily && items.some((i) => i.done) && (
        <button
          className="mt-2 text-xs text-muted hover:underline"
          onClick={() => setItems(items.filter((i) => !i.done))}
        >
          {t("Clear checked")}
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// Editors
// ------------------------------------------------------------------

function WidgetEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  switch (widget.type) {
    case "image":
      return <ImageEditor widget={widget} />;
    case "countdown":
      return <CountdownEditor widget={widget} />;
    case "links":
      return <LinksEditor widget={widget} />;
    case "progress":
      return <ProgressEditor widget={widget} onDone={onDone} />;
    case "checklist":
      return <ChecklistEditor widget={widget} onDone={onDone} />;
    case "weekly":
      return <WeeklyEditor widget={widget} onDone={onDone} />;
    case "notes":
      return <TitleEditor widget={widget} onDone={onDone} />;
    case "pomodoro":
      return <PomodoroEditor />;
    case "streak":
      return <StreakEditor widget={widget} />;
    case "goal":
      return <GoalEditor widget={widget} />;
    case "quote":
      return <QuoteEditor widget={widget} />;
    case "timeline":
      return <TimelineEditor widget={widget} />;
    case "slideshow":
      return <SlideshowEditor widget={widget} />;
    case "clock":
      return <ClockEditor widget={widget} />;
    case "weather":
      return <WeatherEditor widget={widget} />;
    case "embed":
      return <EmbedEditor widget={widget} />;
    case "spotify":
      return <SpotifyEditor widget={widget} />;
    case "habits":
      return <HabitsEditor widget={widget} />;
    case "water":
      return <WaterEditor />;
    case "reading":
      return <ReadingEditor widget={widget} />;
    case "ambient":
    case "lofi":
    case "courses":
      return <TitleEditor widget={widget} onDone={onDone} />;
    case "todayplan":
      return <TodayPlanEditor widget={widget} />;
    case "exams":
      return <CountEditor widget={widget} label={t("Exams shown")} def={t("Next exams")} details />;
    case "panic":
      return <PanicEditor widget={widget} />;
    case "friends":
      return <CountEditor widget={widget} label={t("Friends shown")} def={t("Friends")} />;
    case "studying":
      return <StudyingEditor widget={widget} />;
    case "classes":
      return <TodayPlanEditor widget={widget} def={t("Today's classes")} />;
  }
}

function ChecklistEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  const [cfg, set] = useConfig<"checklist">(widget);
  const { today } = useData();
  return (
    <div>
      <WidgetTitle widget={widget} placeholder={t("Checklist")} onEnter={onDone} />
      <label className="mb-2 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={!!cfg.resetDaily}
          onChange={(e) => set({ resetDaily: e.target.checked, resetOn: today })}
        />
        <span>
          {t("Untick everything every morning")}
          <span className="block text-xs text-muted">{t("For a daily routine. Items stay, only the ticks go.")}</span>
        </span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!cfg.hideDone} onChange={(e) => set({ hideDone: e.target.checked })} />
        {t("Hide ticked items")}
      </label>
    </div>
  );
}

function ProgressEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  const [cfg, set] = useConfig<"progress">(widget);
  const show = cfg.show ?? "chapters";
  return (
    <div>
      <TitleEditor widget={widget} onDone={onDone} />
      <Field label={t("Show")}>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ["chapters", t("Chapters")],
              ["lessons", t("Lessons")],
              ["both", t("Side by side")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ show: id })}
              aria-pressed={show === id}
              className={`h-8 rounded-md border text-xs ${show === id ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

function TitleEditor({ widget, onDone }: { widget: Widget; onDone: () => void }) {
  return (
    <WidgetTitle
      widget={widget}
      onEnter={onDone}
      placeholder={WIDGET_TYPES.find((t) => t.type === widget.type)?.label}
    />
  );
}

function ImageEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useConfig<"image">(widget);
  const zone = useZoneOf()(widget);
  const inBar = zone === "top" || zone === "bottom";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      set({ dataUrl: await shrinkImage(file), url: undefined });
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("Could not read that image."));
    }
    setBusy(false);
  };

  return (
    <div>
      <Field label={t("Upload an image")}>
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
      </Field>
      {busy && <p className="mb-3 text-sm text-muted">{t("Preparing image…")}</p>}
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      <Field label={t("…or paste an image link")}>
        <input
          className="input"
          placeholder="https://…"
          defaultValue={cfg.url ?? ""}
          onBlur={(e) =>
            e.target.value !== (cfg.url ?? "") && set({ url: e.target.value || undefined, dataUrl: undefined })
          }
        />
      </Field>
      <Field label={t("Style")}>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ["plain", t("Plain"), { rotate: false }],
              ["polaroid", t("Polaroid"), { rotate: true, thick: "bottom" }],
              ["side", t("Sideways polaroid"), { rotate: true, thick: "right" }],
            ] as const
          ).map(([id, label, patch]) => {
            const style = !cfg.rotate ? "plain" : cfg.thick === "left" || cfg.thick === "right" ? "side" : "polaroid";
            const on = style === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => !on && set(patch)}
                className={`h-8 rounded-md border text-xs ${on ? "border-accent bg-hover font-semibold" : "border-line text-muted"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {cfg.rotate && (cfg.thick === "left" || cfg.thick === "right") && (
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            {t("Wide edge on the")}
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={cfg.thick === side}
                onClick={() => set({ thick: side })}
                className={`h-7 rounded-md border px-2 capitalize ${cfg.thick === side ? "border-accent bg-hover font-semibold text-text" : "border-line"}`}
              >
                {t(side)}
              </button>
            ))}
          </div>
        )}
      </Field>
      {!inBar && (
        <>
          <Field label={t("Image size: {v}% of the sidebar", { v: cfg.width ?? 100 })}>
            <input
              type="range"
              min={15}
              max={100}
              step={5}
              className="w-full"
              value={cfg.width ?? 100}
              onChange={(e) => set({ width: Number(e.target.value) })}
            />
          </Field>
          <span className="mb-1 block text-xs font-medium text-muted">{t("Position")}</span>
          <div className="flex gap-1">
            {(["left", "center", "right"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => set({ align: a })}
                className={`rounded-md border px-3 py-1 text-sm capitalize ${
                  (cfg.align ?? "center") === a ? "border-accent bg-hover font-medium" : "border-line"
                }`}
              >
                {t(a)}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-2 text-xs text-muted">
        {t("Drag the corner of the widget on your dashboard to resize the image. The widget always fits around it.")}
      </p>
    </div>
  );
}

function LinksEditor({ widget }: { widget: Widget }) {
  const [cfg, set] = useConfig<"links">(widget);
  const items = cfg.items ?? [];
  const setItems = (next: LinkItem[]) => set({ items: next });
  const patch = (id: string, p: Partial<LinkItem>) => setItems(items.map((l) => (l.id === id ? { ...l, ...p } : l)));

  return (
    <div>
      <WidgetTitle widget={widget} label={t("Title (optional)")} />
      <span className="mb-1 block text-xs font-medium text-muted">{t("Button layout")}</span>
      <div className="mb-3 flex gap-1">
        {ALIGN_LABELS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => set({ align: a.id })}
            className={`rounded-md border px-3 py-1 text-sm ${
              (cfg.align ?? "fill") === a.id ? "border-accent bg-hover font-medium" : "border-line"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>
      <span className="mb-1 block text-xs font-medium text-muted">{t("Links")}</span>
      <SortableList
        items={items}
        onReorder={(ids) => setItems(ids.map((id) => items.find((l) => l.id === id)!))}
        className="mb-2 flex flex-col gap-2"
        renderItem={(l, handle) => (
          <div className="flex items-center gap-2">
            {handle}
            <IconPicker size="sm" value={l.icon} onChange={(icon) => patch(l.id, { icon })} />
            <input
              className="input w-28"
              placeholder={t("Label")}
              defaultValue={l.label}
              onBlur={(e) => patch(l.id, { label: e.target.value })}
            />
            <input
              className="input flex-1"
              placeholder="https://…"
              defaultValue={l.url}
              onBlur={(e) => patch(l.id, { url: normalizeUrl(e.target.value) })}
            />
            <button className="icon-btn" onClick={() => setItems(items.filter((x) => x.id !== l.id))}>
              <Trash2 size={14} />
            </button>
          </div>
        )}
      />
      <button
        className="btn text-sm"
        onClick={() => setItems([...items, { id: uid(), label: t("New link"), url: "https://", icon: "🔗" }])}
      >
        <Plus size={14} /> {t("Add link")}
      </button>
    </div>
  );
}

function normalizeUrl(v: string) {
  const s = v.trim();
  if (!s) return s;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
