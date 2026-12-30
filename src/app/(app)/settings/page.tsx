"use client";

import { askConfirm, confirmDelete } from "@/components/Dialogs";
import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Compass,
  Download,
  CalendarClock,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  Palette,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
  Timer,
  Trash2,
  UserRound,
} from "lucide-react";
import { PomodoroEditor } from "@/components/widgets/FocusWidgets";
import { getBackend } from "@/lib/backend";
import { shrinkImage } from "@/lib/image";
import { useData, nextSort } from "@/lib/data";
import { CONTEXT_TYPES } from "@/lib/constants";
import { FONTS, THEMES } from "@/lib/themes";
import type { Context, ContextType, Profile, TagColor } from "@/lib/types";
import {
  currentPush,
  localTimeZone,
  pushOn,
  pushSupport,
  subscribePush,
  testNotification,
  unsubscribePush,
  type PushSupport,
} from "@/lib/push";
import { SortableList } from "@/components/Sortable";
import { ColorPicker, Field, Help, InlineEdit, Modal, Popover, SettingTitle, Tag } from "@/components/ui";
import { IconPicker } from "@/components/IconPicker";
import { AvatarCrop } from "@/components/AvatarCrop";
import { COURSE_LAYOUTS, courseLayoutOf } from "@/components/courses/layouts";
import { TemplatePicker, useApplyTemplate } from "@/components/Onboarding";
import { LayoutPresetList } from "@/components/LayoutPresets";
import { START_TOUR_EVENT, TEMPLATES } from "@/lib/templates";
import { FIXED_TABS, NAV, SETTINGS, STATS } from "@/components/navItems";
import { AppHeader, MenuRow, RowCard, ScreenLink, UserAvatar, closeScreen, useHash } from "@/components/mobile/kit";
import { useIsPhone } from "@/lib/useIsPhone";
import { t, getLang, LANGUAGES, setLanguage } from "@/lib/i18n";

/** What you typed in "Find a setting" (lowercase), and whether the section around a row already matches. */
/** `only`: the one section that shows (on phones), or null for all of them. */
const SearchCtx = createContext<{ q: string; groupHit: boolean; only: string | null }>({
  q: "",
  groupHit: false,
  only: null,
});

/** Plain text of a title or help text, for searching. */
const textOf = (n: React.ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join(" ") : "";

const matches = (q: string, ...parts: (React.ReactNode | undefined)[]) =>
  !q || q.split(/\s+/).every((w) => parts.map(textOf).join(" ").toLowerCase().includes(w));

export default function SettingsPage() {
  const { profile, setProfile } = useData();
  const active = useActiveSection();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const isPhone = useIsPhone();
  // On phones, Settings is a list of sections and each opens as its own screen (#appearance).
  const hash = useHash();
  const only = isPhone ? (GROUPS.find(([id]) => id === hash)?.[0] ?? null) : null;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [only]);
  // Find a setting by name or by what it does ("snow", "rest days", "sound").
  const search = (
    <label className="relative block w-full md:ml-auto md:w-64">
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        className="input pl-8 pr-8"
        placeholder={t("Find a setting…")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        aria-label={t("Find a setting")}
      />
      {query && (
        <button
          className="icon-btn absolute right-1 top-1/2 -translate-y-1/2"
          onClick={() => setQuery("")}
          aria-label={t("Clear")}
        >
          <X size={13} />
        </button>
      )}
    </label>
  );
  return (
    // A list of sections on the left that follows you as you scroll.
    <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-[176px_minmax(0,1fr)] lg:gap-10">
      {!isPhone && (
        <aside className="hidden lg:block">
          <nav className="sticky top-20 flex flex-col gap-0.5 pt-14 text-sm" aria-label={t("Settings sections")}>
            {GROUPS.map(([id, label, GroupIcon]) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={active === id ? "true" : undefined}
                className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 ${
                  active === id ? "bg-hover font-medium text-text" : "text-muted hover:bg-hover hover:text-text"
                }`}
              >
                <GroupIcon size={15} className="shrink-0" />
                {label}
              </a>
            ))}
          </nav>
        </aside>
      )}
      <div className="min-w-0 max-w-3xl">
        {isPhone ? (
          <>
            <AppHeader title={only ? GROUPS.find(([id]) => id === only)![1] : t("Settings")} back={closeScreen} />
            {!only && <div className="mb-4">{search}</div>}
            {!only && !q && <SettingsIndex />}
          </>
        ) : (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="page-title text-3xl font-bold">{t("Settings")}</h1>
            {search}
          </div>
        )}

        <SearchCtx.Provider value={{ q, groupHit: false, only: isPhone && !q ? (only ?? "none") : null }}>
          <div data-settings-search={q ? "" : undefined}>
            {q && (
              <p className="settings-empty mb-6 rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                {t("No setting matches “{trim}”. Widgets have their own settings: hover over one and click the gear.", {
                  trim: query.trim(),
                })}
              </p>
            )}
            <ProfileSection />

            <Group id="appearance" title={t("Appearance")}>
              <Row
                title={t("Language")}
                help={t("The language of the whole app on every device you use.")}
                keywords="language taal dutch nederlands english engels"
              >
                <div className="flex flex-wrap gap-1">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => {
                        if (l.id === getLang()) return;
                        setProfile({ language: l.id });
                        // Give the change a moment to save before the page reloads in the new language.
                        setTimeout(() => setLanguage(l.id), 400);
                      }}
                      aria-pressed={getLang() === l.id}
                      className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
                        getLang() === l.id ? "border-accent bg-hover font-medium" : "border-line"
                      }`}
                    >
                      <span aria-hidden>{l.flag}</span>
                      {l.label}
                    </button>
                  ))}
                </div>
              </Row>
              <Row
                title={t("Theme")}
                help={t("The colors of the whole app.")}
                keywords={t("dark light mode colors christmas snow countdown days till christmas")}
                more={t("Your exam day color and the bunny's grass can follow the theme too.")}
              >
                {(["light", "dark"] as const).map((mode) => (
                  <div key={mode} className="mb-3 last:mb-0">
                    <div className="mb-1.5 text-xs text-muted">{mode === "light" ? t("Light") : t("Dark")}</div>
                    <div className="flex flex-wrap gap-3">
                      {THEMES.filter((t) => t.mode === mode).map((t) => (
                        <button
                          key={t.id}
                          data-theme={t.id}
                          onClick={() => setProfile({ theme: t.id })}
                          className={`w-36 rounded-lg border-2 p-3 text-left max-md:w-[calc(50%-6px)] ${profile?.theme === t.id ? "border-accent" : "border-line"}`}
                          style={{ background: "var(--bg)", color: "var(--text)" }}
                        >
                          {/* The theme's own colors: its accent, text, soft text and lines. */}
                          <div className="mb-2 flex gap-1">
                            {(["accent", "text", "muted", "line"] as const).map((s) => (
                              <span key={s} className="h-3 flex-1 rounded-sm" style={{ background: `var(--${s})` }} />
                            ))}
                          </div>
                          <span className="flex items-center gap-1 text-sm font-medium">
                            {t.name}
                            {profile?.theme === t.id && <Check size={14} />}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {profile?.theme?.startsWith("christmas") && (
                  <div className="mt-3">
                    <Toggle
                      on={profile?.snow !== false}
                      onChange={(v) => setProfile({ snow: v })}
                      label={t("Falling snow")}
                      hint={t(
                        "Gentle snow over the app with the Christmas themes. It never gets in the way of clicks, and stays off if your device asks for less motion.",
                      )}
                    />
                    <Toggle
                      on={profile?.xmas_countdown !== false}
                      onChange={(v) => setProfile({ xmas_countdown: v })}
                      label={t("Days till Christmas in the top bar")}
                      hint={t("A small gift counting down the days, from 40 days before Christmas.")}
                    />
                  </div>
                )}
              </Row>
              <Row title={t("Font")} keywords={t("serif mono typeface letters")}>
                <div className="flex flex-wrap gap-3">
                  {FONTS.map((f) => {
                    const active = (profile?.font ?? "default") === f.id;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setProfile({ font: f.id })}
                        className={`flex w-24 flex-col items-center rounded-lg border-2 py-3 ${active ? "border-accent" : "border-line"}`}
                      >
                        <span className="text-2xl" style={{ fontFamily: f.css }}>
                          {f.sample}
                        </span>
                        <span className="mt-1 text-xs text-muted">{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              </Row>
              <Row
                title={t("Icons")}
                keywords={t("bold thick thin")}
                help={t("Thin or thick lines for the icons across the app.")}
              >
                <div className="flex gap-3">
                  {(["regular", "bold"] as const).map((w) => {
                    const active = (profile?.icon_weight ?? "regular") === w;
                    return (
                      <button
                        key={w}
                        onClick={() => setProfile({ icon_weight: w })}
                        className={`flex w-24 flex-col items-center rounded-lg border-2 py-3 ${active ? "border-accent" : "border-line"}`}
                      >
                        <span className="flex gap-1 text-text">
                          <GraduationCap size={22} strokeWidth={w === "bold" ? 2.75 : 2} />
                          <FlaskConical size={22} strokeWidth={w === "bold" ? 2.75 : 2} />
                        </span>
                        <span className="mt-1 text-xs capitalize text-muted">{t(w)}</span>
                      </button>
                    );
                  })}
                </div>
              </Row>
              <Row
                title={t("Density")}
                keywords={t("compact comfortable spacing")}
                help={t("Compact puts a bit less space between things, so more fits on screen.")}
              >
                <div className="flex gap-1">
                  {(["comfortable", "compact"] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => setProfile({ density: d })}
                      className={`rounded-md border px-3 py-1.5 text-sm capitalize ${
                        (profile?.density ?? "comfortable") === d ? "border-accent bg-hover font-medium" : "border-line"
                      }`}
                    >
                      {t(d)}
                    </button>
                  ))}
                </div>
              </Row>
            </Group>

            <LayoutSection />

            <Group id="courses" title={t("Courses & tasks")}>
              <LessonsSection />
              <ContextsSection />
            </Group>

            <NotificationsSection />
            <WidgetSection />

            <TimerSection />
            <PlanSection />

            <ElsewhereSection />

            <StartSection />

            <PrivacySection />
          </div>
        </SearchCtx.Provider>
      </div>
    </div>
  );
}

/** The section you're looking at, for the list on the left. */
function useActiveSection() {
  const [active, setActive] = useState<string>(GROUPS[0][0] as string);
  useEffect(() => {
    const els = GROUPS.map(([id]) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const onScroll = () => {
      // The last section whose top has passed a line a third of the way down the screen.
      const line = window.innerHeight / 3;
      let current: string | undefined = els[0]?.id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) current = el.id;
      // At the very bottom the last section wins, even if it's short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = els.at(-1)?.id;
      if (current) setActive(current as string);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  return active;
}

/** Settings that live on their own page, so they're near what they change. Links open them directly. */
function ElsewhereSection() {
  const links: { href: string; title: string; text: string; keywords: string; icon: React.ElementType }[] = [
    {
      href: "/day#settings",
      title: t("My Day settings"),
      text: t("Which tasks show, the progress bar style (animals too), the planner's day parts and sidebar."),
      keywords: t("bunny dachshund piggy fish reindeer grass rollover week planner progress"),
      icon: Sun,
    },
    {
      href: "/exams#plan-settings",
      title: t("Exam plan settings"),
      text: t("Parts of the day, rest days, what Auto-fill plans and the exam day color."),
      keywords: t("weekends review day morning afternoon evening chapters lessons"),
      icon: CalendarCheck,
    },
    {
      href: "/timetable#calendar-links",
      title: t("Calendar links"),
      text: t("Keep your timetable in sync with TimeEdit, Google Calendar or Outlook."),
      keywords: t("ics ical feed subscribe classes"),
      icon: CalendarDays,
    },
  ];
  return (
    <Group
      id="elsewhere"
      title={t("On other pages")}
      help={t("Some settings sit on the page they change.")}
      more={t("Each widget also has its own settings: hover over it and click the gear.")}
    >
      {links.map(({ href, title, text, keywords, icon: LinkIcon }) => (
        <ElsewhereLink key={href} href={href} title={title} text={text} keywords={keywords} icon={LinkIcon} />
      ))}
    </Group>
  );
}

function ElsewhereLink({
  href,
  title,
  text,
  keywords,
  icon: LinkIcon,
}: {
  href: string;
  title: string;
  text: string;
  keywords: string;
  icon: React.ElementType;
}) {
  const { q, groupHit } = useContext(SearchCtx);
  if (q && !groupHit && !matches(q, title, text, keywords)) return null;
  return (
    <Link href={href} data-setting className="flex items-center gap-3 p-4 hover:bg-hover">
      <LinkIcon size={18} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted">{text}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-muted" />
    </Link>
  );
}

const GROUPS = [
  ["profile", t("Profile"), UserRound],
  ["appearance", t("Appearance"), Palette],
  ["dashboard", t("Layout"), LayoutDashboard],
  ["courses", t("Courses & tasks"), BookOpen],
  ["notifications", t("Notifications"), Bell],
  ["phone-widget", t("Phone widget"), Smartphone],
  ["timer", t("Timer"), Timer],
  ["plan", t("Plan settings"), CalendarClock],
  ["elsewhere", t("On other pages"), ExternalLink],
  ["start", t("Getting started"), Compass],
  ["privacy", t("Privacy"), ShieldCheck],
] as const;

/** The first screen of Settings on phones: you, and a row for every section. */
function SettingsIndex() {
  const { user } = useData();
  return (
    <>
      <ScreenLink id="profile" className="card press mb-4 flex items-center gap-3.5 p-4">
        <UserAvatar size={52} />
        <span className="min-w-0 flex-1">
          <span className="app-title block truncate text-lg font-semibold">{user?.name || t("Profile")}</span>
          <span className="block truncate text-sm text-muted">{user?.email}</span>
        </span>
        <ChevronRight size={17} className="shrink-0 text-muted opacity-60" />
      </ScreenLink>
      <RowCard>
        {GROUPS.filter(([id]) => id !== "profile").map(([id, label, GroupIcon]) => (
          <MenuRow key={id} screen={id} icon={<GroupIcon size={17} />} label={label} />
        ))}
      </RowCard>
    </>
  );
}

/** Your name and picture, as you and your friends see them. */
function ProfileSection() {
  const { user, profile, setProfile } = useData();
  const [err, setErr] = useState<string | null>(null);
  const [cropping, setCropping] = useState<string | null>(null);
  const initial = (user?.name || user?.email || "?").trim()[0]?.toUpperCase();
  const pick = async (file?: File) => {
    if (!file) return;
    setErr(null);
    try {
      // First a working copy for the crop window; the saved picture is small (stored with your settings).
      setCropping(await shrinkImage(file, 1200));
    } catch {
      setErr(t("Could not read that image."));
    }
  };
  return (
    <Group id="profile" title={t("Profile")}>
      {cropping && (
        <AvatarCrop
          src={cropping}
          onCancel={() => setCropping(null)}
          onDone={(photo) => {
            setProfile({ photo });
            setCropping(null);
          }}
        />
      )}
      <Row
        title={t("Name and picture")}
        keywords={t("profile photo avatar display name")}
        help={t("How you show up in the app, on the Friends tab and in study rooms.")}
      >
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.photoURL}
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-hover text-xl font-semibold">
              {initial}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <input
              className="input mb-2"
              placeholder={t("Your name")}
              defaultValue={profile?.display_name ?? user?.name ?? ""}
              maxLength={40}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (profile?.display_name ?? "")) setProfile({ display_name: v || null });
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn cursor-pointer">
                <Camera size={14} /> {t("Change picture")}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {profile?.photo && (
                <button className="btn text-muted" onClick={() => setProfile({ photo: null })}>
                  {t("Use my login picture")}
                </button>
              )}
            </div>
            {err && <p className="mt-1 text-sm text-danger">{err}</p>}
          </div>
        </div>
      </Row>
    </Group>
  );
}

/** A titled block of settings, drawn as one card with a line between rows. */
function Group({
  id,
  title,
  help,
  more,
  children,
}: {
  id: string;
  title: string;
  help?: React.ReactNode;
  more?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { q, only } = useContext(SearchCtx);
  if (only && only !== id) return null;
  // Typing a section's name shows all of it; otherwise only the matching settings in it.
  const groupHit = !!q && matches(q, title);
  return (
    <SearchCtx.Provider value={{ q, groupHit, only }}>
      <section id={id} data-settings-group className="mb-10 scroll-mt-28 lg:scroll-mt-20">
        {/* On its own screen the title is already at the top. */}
        {only !== id && (
          <SettingTitle
            className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase"
            help={help}
            more={more}
          >
            {title}
          </SettingTitle>
        )}
        <div className="divide-y divide-line rounded-xl border border-line bg-surface max-md:rounded-[20px] max-md:border-transparent">
          {children}
        </div>
      </section>
    </SearchCtx.Provider>
  );
}

/** One setting: its name with a help "?" and the controls below. */
function Row({
  title,
  help,
  more,
  keywords,
  children,
}: {
  title: string;
  help?: React.ReactNode;
  more?: React.ReactNode;
  /** Extra words "Find a setting" should know this row by. */
  keywords?: string;
  children: React.ReactNode;
}) {
  const { q, groupHit } = useContext(SearchCtx);
  if (q && !groupHit && !matches(q, title, help, more, keywords)) return null;
  return (
    <div className="p-4" data-setting>
      <SettingTitle className="mb-2 text-sm font-medium" help={help} more={more}>
        {title}
      </SettingTitle>
      {children}
    </div>
  );
}

function LessonsSection() {
  const { profile, setProfile, courses, update } = useData();
  const on = !!profile?.lessons_default;
  return (
    <Row
      title={t("Lessons")}
      keywords={t("timetable track les")}
      help={t("Lessons help you keep up during the year. Chapters are what you plan for your exams.")}
      more={t("Turn lessons on if you like to tick off each lesson after class.")}
    >
      <Toggle
        on={on}
        onChange={(v) => {
          setProfile({ lessons_default: v });
          // Every course follows this switch again; you can still change one course in its edit window.
          courses
            .filter((c) => c.track_lessons != null)
            .forEach((c) => update("courses", c.id, { track_lessons: null }));
        }}
        label={t("Track lessons in all my courses")}
        hint={t(
          "Each course card gets a Chapters | Lessons switch. You can turn it off for one course when you edit it.",
        )}
      />
      <Toggle
        on={!!profile?.lessons_from_timetable}
        onChange={(v) => setProfile({ lessons_from_timetable: v })}
        label={t("Fill in lessons from my timetable")}
        hint={t(
          "Classes on your Timetable that belong to a course become lessons with their date, up to two weeks ahead. Lessons you delete don't come back.",
        )}
      />
    </Row>
  );
}

function ContextsSection() {
  const { contexts, insert, reorder } = useData();
  const [name, setName] = useState("");
  const [type, setType] = useState<ContextType>("personal");

  const add = () => {
    if (!name.trim()) return;
    insert("contexts", {
      name: name.trim(),
      type,
      icon: "📌",
      color: "gray",
      sort: nextSort(contexts),
    });
    setName("");
  };

  return (
    <Row
      title={t("Contexts")}
      keywords={t("labels tags categories sport personal")}
      help={t("The labels you pick for a task, next to your courses. For example Personal, Chores or Lab prep.")}
      more={t(
        "Your courses show up automatically, so you don't need to add them here. Drag to reorder. Tasks in a Sport / exercise context can go in your planner but never count toward your study stats.",
      )}
    >
      <SortableList
        items={contexts}
        onReorder={(ids) => reorder("contexts", ids)}
        className="mb-3 flex flex-col gap-1"
        renderItem={(c, handle) => <ContextRow ctx={c} handle={handle} />}
      />
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input
          className="input basis-full sm:basis-auto"
          placeholder={t("New context name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <select
          className="input min-w-0 flex-1 sm:w-36 sm:flex-none"
          value={type}
          onChange={(e) => setType(e.target.value as ContextType)}
        >
          {CONTEXT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={add}>
          <Plus size={14} /> {t("Add")}
        </button>
      </div>
    </Row>
  );
}

function ContextRow({ ctx, handle }: { ctx: Context; handle: React.ReactNode }) {
  const { update, remove } = useData();
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface p-2">
      {handle}
      <IconPicker size="sm" value={ctx.icon} onChange={(icon) => update("contexts", ctx.id, { icon })} />
      <div className="min-w-0 flex-1 truncate">
        <InlineEdit value={ctx.name} onSave={(name) => update("contexts", ctx.id, { name })} className="text-sm" />
      </div>
      <select
        className="input w-24 shrink-0 py-1 text-sm sm:w-32"
        value={ctx.type}
        onChange={(e) => update("contexts", ctx.id, { type: e.target.value as ContextType })}
      >
        {CONTEXT_TYPES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
      <Popover
        width={250}
        align="right"
        trigger={({ toggle }) => (
          <button onClick={toggle} title={t("Color")} className="flex h-8 items-center rounded-md px-1 hover:bg-hover">
            <Tag color={ctx.color}>{t("Aa")}</Tag>
          </button>
        )}
      >
        {() => (
          <div className="p-2">
            <ColorPicker value={ctx.color} onChange={(color: TagColor) => update("contexts", ctx.id, { color })} />
          </div>
        )}
      </Popover>
      <button
        className="icon-btn"
        title={t("Delete")}
        onClick={() =>
          confirmDelete(`"${ctx.name}"`, t("Tasks keep existing without a context.")).then(
            (ok) => ok && remove("contexts", ctx.id),
          )
        }
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

/**
 * Plan settings: how the week planner (My Day) and the exam planner treat time.
 * One Row per setting, so more time settings can slot in here later.
 */
function PlanSection() {
  const { profile, setProfile } = useData();
  return (
    <Group id="plan" title={t("Plan settings")}>
      <Row
        title={t("Estimated time")}
        keywords={t("estimate duration minutes hours planner exam plan my day how long")}
        help={t("Say how long a planned block will take, in My Day and the exam planner.")}
        more={t(
          "Turning it off hides the time picker, the little clock labels on blocks and the day totals. Times you already set are kept and come back when you turn it on again.",
        )}
      >
        <Toggle
          on={profile?.plan_est !== false}
          onChange={(v) => setProfile({ plan_est: v })}
          label={t("Show estimated time")}
          hint={t("When you add a block, and on the blocks in your plan.")}
        />
      </Row>
      <Row
        title={t("Advanced time keeping")}
        keywords={t("advanced time keeping chapter estimate hours ready master progress time spent per chapter")}
        help={t("Say how long each chapter takes, and see your progress in hours instead of chapters.")}
        more={t(
          "Each chapter gets a small clock: set the time to get it ready and the extra time to master it. The time you study on a chapter is counted for you, from a timer started on a planned chapter or a study room session where you're working on it. Course cards and the progress widget can then switch between chapters and time, and Stats compares your estimates with the time you spent.",
        )}
      >
        <Toggle
          on={!!profile?.adv_time}
          onChange={(v) => setProfile({ adv_time: v })}
          label={t("Time estimates per chapter")}
          hint={t("Time estimates per chapter, and progress in time.")}
        />
      </Row>
    </Group>
  );
}

const TIMES = Array.from({ length: 34 }, (_, i) => {
  // 05:00 to 21:30, every half hour.
  const m = 5 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

/** Phone notifications: a morning overview of today and reminders before tasks are due. */
function NotificationsSection() {
  const { profile, setProfile } = useData();
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [here, setHere] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    // Only known in the browser (the page is also drawn on the server), so read it after the first render.
    Promise.resolve()
      .then(() => setSupport(pushSupport()))
      .then(() => currentPush())
      .then((s) => setHere(s?.endpoint ?? null))
      .catch(() => {});
  }, []);
  const subs = profile?.push_subs ?? [];
  const onHere = !!here && subs.some((s) => s.endpoint === here);
  const morning = profile?.notify_morning !== false;
  const due = profile?.notify_due !== false;
  const save = (patch: Partial<Profile>) => {
    const next = { ...profile, ...patch };
    setProfile({ ...patch, push_on: pushOn(next), tz: localTimeZone() });
  };
  const enable = async () => {
    setBusy(true);
    setErr(null);
    try {
      const sub = await subscribePush();
      if (!sub) {
        setErr(
          typeof Notification !== "undefined" && Notification.permission === "denied"
            ? t(
                "Notifications are blocked for this site. Allow them in your browser or phone settings, then try again.",
              )
            : t("This browser can't show notifications."),
        );
        return;
      }
      setHere(sub.endpoint);
      save({ push_subs: [...subs.filter((s) => s.endpoint !== sub.endpoint), sub] });
    } catch {
      setErr(t("Couldn't turn on notifications. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (endpoint: string) => {
    if (endpoint === here) {
      await unsubscribePush().catch(() => null);
      setHere(null);
    }
    save({ push_subs: subs.filter((s) => s.endpoint !== endpoint) });
  };
  const timeSelect = (value: string, onChange: (v: string) => void, disabled: boolean) => (
    <select
      className="input w-24 py-1 text-sm"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {TIMES.includes(value) ? null : <option value={value}>{value}</option>}
      {TIMES.map((tm) => (
        <option key={tm} value={tm}>
          {tm}
        </option>
      ))}
    </select>
  );
  return (
    <Group id="notifications" title={t("Notifications")}>
      <Row
        title={t("Phone notifications")}
        keywords={t("push reminder morning due phone alert")}
        help={t("Get a notification every morning with what's on today, and a reminder before a task is due.")}
        more={t(
          "Turn them on on every phone or computer that should get them. On an iPhone, first add studydough to your Home Screen (Share › Add to Home Screen) and open it from there.",
        )}
      >
        {support === "ios-install" ? (
          <p className="text-sm text-muted">
            {t(
              "On an iPhone or iPad, notifications only work from the Home Screen app: tap Share › Add to Home Screen, open studydough from there and come back here.",
            )}
          </p>
        ) : support === "not-setup" ? (
          <p className="text-sm text-muted">{t("Notifications aren't set up on this site yet.")}</p>
        ) : support === "unsupported" ? (
          <p className="text-sm text-muted">{t("This browser can't show notifications.")}</p>
        ) : onHere ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm">
              <Check size={15} className="text-accent" /> {t("On for this device")}
            </span>
            <button
              className="btn ml-auto text-sm"
              onClick={() =>
                testNotification(
                  t("studydough"),
                  t("This is what your notifications look like. See you tomorrow morning!"),
                ).catch(() => setErr(t("Couldn't show a test notification.")))
              }
            >
              {t("Send a test")}
            </button>
            <button
              className="btn text-sm"
              disabled={!!profile?.push_test}
              onClick={() => setProfile({ push_test: true })}
              title={t("Sends a real push from the server to all your devices, like the morning overview")}
            >
              {profile?.push_test ? t("Coming in a few minutes…") : t("Test from the server")}
            </button>
          </div>
        ) : (
          <button className="btn btn-primary text-sm" onClick={enable} disabled={busy}>
            <Bell size={14} /> {busy ? t("One moment…") : t("Turn on for this device")}
          </button>
        )}
        {err && <p className="mt-2 text-xs text-danger">{err}</p>}
        {subs.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {subs.map((s) => (
              <li key={s.endpoint} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-muted">
                  {s.device}
                  {s.endpoint === here ? ` · ${t("this device")}` : ""}
                </span>
                <button
                  className="icon-btn"
                  onClick={() => remove(s.endpoint)}
                  title={t("Remove")}
                  aria-label={t("Remove")}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Row>
      <Row
        title={t("Morning overview")}
        keywords={t("today plan wake up daily summary")}
        help={t("What's on today: exams, planned study blocks and tasks that are due or late.")}
      >
        <div className="flex flex-wrap items-center gap-x-3">
          <Toggle on={morning} onChange={(v) => save({ notify_morning: v })} label={t("Every morning at")} />
          {timeSelect(profile?.notify_morning_at ?? "07:30", (v) => save({ notify_morning_at: v }), !morning)}
        </div>
      </Row>
      <Row
        title={t("Due soon")}
        keywords={t("deadline task to-do reminder")}
        help={t("A reminder for each task or to-do that's coming up, once per due date.")}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Toggle on={due} onChange={(v) => save({ notify_due: v })} label={t("Remind me")} />
          <select
            className="input w-auto py-1 text-sm"
            value={profile?.notify_due_days ?? 1}
            disabled={!due}
            onChange={(e) => save({ notify_due_days: Number(e.target.value) })}
          >
            <option value={0}>{t("on the day it's due")}</option>
            <option value={1}>{t("1 day before")}</option>
            <option value={2}>{t("2 days before")}</option>
            <option value={3}>{t("3 days before")}</option>
            <option value={7}>{t("a week before")}</option>
          </select>
          <span className="text-sm">{t("at")}</span>
          {timeSelect(profile?.notify_due_at ?? "18:00", (v) => save({ notify_due_at: v }), !due)}
        </div>
      </Row>
    </Group>
  );
}

/** Advanced timer settings: the window that pops up when a focus block or the stopwatch ends. */
function WidgetSection() {
  const { profile, setWidgetLink } = useData();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = profile?.widget_link;
  const change = async (on: boolean) => {
    setBusy(true);
    setErr(null);
    setCopied(false);
    try {
      await setWidgetLink(on);
    } catch {
      setErr(t("Couldn't change the widget link. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/api/widget/${id}`);
      setCopied(true);
    } catch {
      setErr(t("Couldn't copy the link."));
    }
  };
  return (
    <Group id="phone-widget" title={t("Phone widget")}>
      <Row
        title={t("Widget link")}
        keywords={t("home screen android study time private link")}
        help={t("A private link that lets a widget on your phone show your study time.")}
        more={t(
          "Anyone with the link can see your study minutes of the last two weeks, your course names and your streak, nothing else. Turn it off to make the link stop working.",
        )}
      >
        <div className="flex flex-wrap gap-2">
          {id ? (
            <>
              <button className="btn" onClick={copy}>
                {copied ? t("Copied") : t("Copy widget link")}
              </button>
              <button className="btn text-danger" disabled={busy} onClick={() => change(false)}>
                {t("Turn off")}
              </button>
            </>
          ) : (
            <button className="btn" disabled={busy} onClick={() => change(true)}>
              {t("Make a widget link")}
            </button>
          )}
        </div>
        {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      </Row>
    </Group>
  );
}

function TimerSection() {
  const { profile, setProfile } = useData();
  const review = profile?.session_review !== false;
  return (
    <Group id="timer" title={t("Timer")}>
      <Row
        title={t("Focus timer")}
        keywords={t("pomodoro minutes break rounds sound")}
        help={t("How long a focus block and the breaks last.")}
        more={t(
          "The same as the settings of your focus timer widget: both change together, on the dashboard and in My Day. They also work without a focus timer widget, in focus mode (Z) and with F.",
        )}
      >
        <PomodoroEditor compact />
      </Row>
      <Row
        title={t("When a session ends")}
        keywords={t("efficiency rate review correct time stopwatch")}
        help={t("Works for the Pomodoro timer, the stopwatch and study rooms.")}
        more={t(
          "Forgot to pause while you ate or chatted? Take that time off before it's saved. Efficiency is your own rating of how well it went; Stats shows when you study best.",
        )}
      >
        <Toggle
          on={review}
          onChange={(v) => setProfile({ session_review: v })}
          label={t("Let me correct the time I studied")}
          hint={t(
            "A small window shows the time the timer measured. Change it, or save it as it is. Off saves sessions straight away.",
          )}
        />
        <div className={review ? "" : "pointer-events-none opacity-50"}>
          <Toggle
            on={review && profile?.session_efficiency !== false}
            onChange={(v) => setProfile({ session_efficiency: v })}
            label={t("Rate my study efficiency (0-100%)")}
            hint={t("A red to green slider in the same window. Skip it whenever you like.")}
          />
        </div>
      </Row>
      <Row
        title={t("QR code for your app blocker")}
        keywords={t("foqos kairos unlock apps scan break popup")}
        help={t("Scan it to use your blocked apps again. The QR button next to the timer on a break always shows it.")}
      >
        <Toggle
          on={!!profile?.break_qr_auto}
          onChange={(v) => setProfile({ break_qr_auto: v })}
          label={t("Show it automatically")}
          hint={t(
            "On every break, when you stop studying and when you leave a study room. On a computer or tablet, not on your phone.",
          )}
        />
      </Row>
    </Group>
  );
}

function Toggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`}
        />
      </button>
      <span className="text-sm">{label}</span>
      {hint && <Help>{hint}</Help>}
    </label>
  );
}

function LayoutSection() {
  const { profile, setProfile } = useData();
  const layout = courseLayoutOf(profile);
  return (
    <Group
      id="dashboard"
      title={t("Layout")}
      help={t("The top bar and how your dashboard is laid out.")}
      more={t(
        "Drag widgets by their grip to move them, also between sidebars and bars. Drag a widget's bottom-right corner to resize it, and a sidebar's inner edge to make it wider.",
      )}
    >
      <TabsRow />
      <Row
        title={t("Widget areas")}
        keywords={t("left sidebar top bar bottom bar")}
        help={t("Extra places for widgets, next to the right sidebar.")}
        more={t("Turning an area off moves its widgets to the right sidebar until you turn it back on.")}
      >
        <Toggle on={!!profile?.left_bar} onChange={(v) => setProfile({ left_bar: v })} label={t("Left sidebar")} />
        <Toggle
          on={!!profile?.top_bar}
          onChange={(v) => setProfile({ top_bar: v })}
          label={t("Top bar")}
          hint={t("Widgets side by side above the dashboard.")}
        />
        <Toggle
          on={!!profile?.bottom_bar}
          onChange={(v) => setProfile({ bottom_bar: v })}
          label={t("Bottom bar")}
          hint={t("Widgets side by side below your courses.")}
        />
      </Row>
      <Row
        title={t("Layout presets")}
        keywords={t("save layout exam period")}
        help={t(
          "Save your dashboard and My Day together, like “Exam period” and “Normal week”, and switch in one click.",
        )}
        more={t(
          "A preset remembers every widget (on the dashboard and in My Day's own sidebar), where it sits and its size, plus the widget areas, course cards and My Day look. Your courses, tasks and other data stay the same. Switch from here or with Ctrl+K.",
        )}
      >
        <LayoutPresetList />
      </Row>
      <Row
        title={t("Course cards")}
        keywords={t("columns masonry list grid dashboard")}
        help={t("How your course cards are arranged on the dashboard.")}
      >
        <div className="flex flex-wrap gap-1">
          {COURSE_LAYOUTS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setProfile({ course_layout: id })}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
                layout === id ? "border-accent bg-hover font-medium" : "border-line"
              }`}
            >
              <Icon size={14} /> {label.replace(" (cards pack together)", "")}
            </button>
          ))}
        </div>
      </Row>
    </Group>
  );
}

function PrivacySection() {
  const { exportData, deleteAccount, user } = useData();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kind = getBackend().reauthKind();

  const download = () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `studydough-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      await deleteAccount(kind === "password" ? password : undefined);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      setErr(
        code === "auth/invalid-credential" || code === "auth/wrong-password"
          ? t("That password isn't right.")
          : code === "auth/popup-closed-by-user"
            ? t("The Google window was closed. Try again to confirm it's you.")
            : e instanceof Error
              ? e.message
              : t("Something went wrong."),
      );
      setBusy(false);
    }
  };

  return (
    <Group id="privacy" title={t("Privacy & your data")}>
      <Row
        title={t("Your data")}
        keywords={t("download export delete account gdpr privacy")}
        help={t("Take all your data with you, or delete your account at any time.")}
        more={t("Download gives you one file with everything in your account. Deleting can't be undone.")}
      >
        <p className="mb-3 text-sm text-muted">
          {t("Read how your data is handled in the")}{" "}
          <Link href="/privacypolicy" className="text-accent underline">
            {t("privacy policy")}
          </Link>
          .
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={download}>
            <Download size={14} /> {t("Download my data")}
          </button>
          <button className="btn text-danger" onClick={() => setConfirming(true)}>
            <Trash2 size={14} /> {t("Delete my account")}
          </button>
        </div>
        {confirming && (
          <Modal title={t("Delete your account?")} onClose={() => !busy && setConfirming(false)} width={440}>
            <p className="mb-3 text-sm">
              {t(
                "This permanently deletes your account ({email}) and everything in it: tasks, courses, chapters, notes, exams, your plan, widgets, photos, study time, your Friends summary and courses you shared. It can't be undone.",
                { email: user?.email },
              )}
            </p>
            <p className="mb-3 text-sm text-muted">{t("Tip: download your data first if you want to keep a copy.")}</p>
            <Field label={t('Type "delete" to confirm')}>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
            </Field>
            {kind === "password" && (
              <Field label={t("Your password")}>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            )}
            {kind === "google" && (
              <p className="mb-3 text-xs text-muted">{t("A Google window will ask you to confirm it's you.")}</p>
            )}
            {err && <p className="mb-2 text-sm text-danger">{err}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn" onClick={() => setConfirming(false)} disabled={busy}>
                {t("Cancel")}
              </button>
              <button
                className="btn btn-primary !bg-[var(--danger)]"
                disabled={busy || typed.trim().toLowerCase() !== "delete" || (kind === "password" && !password)}
                onClick={remove}
              >
                {busy ? t("Deleting…") : t("Delete everything")}
              </button>
            </div>
          </Modal>
        )}
      </Row>
    </Group>
  );
}

function StartSection() {
  const applyTemplate = useApplyTemplate();
  const [pick, setPick] = useState("student");
  const [done, setDone] = useState(false);
  return (
    <Group id="start" title={t("Getting started")}>
      <Row
        title={t("Tour")}
        keywords={t("help onboarding")}
        help={t("A short walk through the app, like the first time you signed in.")}
      >
        <button className="btn" onClick={() => window.dispatchEvent(new Event(START_TOUR_EVENT))}>
          <Compass size={14} /> {t("Show the tour")}
        </button>
      </Row>
      <Row
        title={t("Starter layouts")}
        keywords={t("templates widgets reset")}
        help={t("Start over with a ready-made set of dashboard widgets.")}
        more={t("A layout only replaces the widgets on your dashboard. Your courses, tasks and other data stay.")}
      >
        <TemplatePicker value={pick} onChange={setPick} />
        <div className="mt-3 flex items-center gap-3">
          <button
            className="btn"
            onClick={async () => {
              const tk = TEMPLATES.find((x) => x.id === pick);
              if (
                !tk ||
                !(await askConfirm(t("Use the “{name}” layout?", { name: tk.name }), {
                  body: t("This replaces the widgets on your dashboard."),
                  ok: t("Replace widgets"),
                }))
              )
                return;
              applyTemplate(tk);
              setDone(true);
              setTimeout(() => setDone(false), 2500);
            }}
          >
            {t("Apply layout")}
          </button>
          {done && (
            <span className="flex items-center gap-1 text-sm text-muted">
              <Check size={14} /> {t("Done. Have a look at your dashboard.")}
            </span>
          )}
        </div>
      </Row>
    </Group>
  );
}

/** Turn top bar tabs off to keep the bar simple. Hidden pages still open from Ctrl K. */
function TabsRow() {
  const { profile, setProfile } = useData();
  const hidden = profile?.hidden_tabs ?? [];
  const tabs = [...NAV, STATS, SETTINGS];
  return (
    <Row
      title={t("Tabs in the top bar")}
      keywords={t("navigation menu hide pages stats friends")}
      help={t("Turn off the tabs you don't use to keep the top bar simple.")}
      more={t(
        "Dashboard and Settings always stay. A hidden page still works: open it with Ctrl K, and anything on it (like your exams or friends) keeps working as before. On phones the bottom tab bar follows the same choice.",
      )}
    >
      <div className="flex flex-wrap gap-2">
        {tabs.map(({ href, label, icon: TabIcon }) => {
          const fixed = FIXED_TABS.includes(href);
          const on = fixed || !hidden.includes(href);
          return (
            <button
              key={href}
              type="button"
              aria-pressed={on}
              disabled={fixed}
              title={
                fixed
                  ? t("{label} always stays", { label: label })
                  : on
                    ? t("Hide {label}", { label: label })
                    : t("Show {label}", { label: label })
              }
              onClick={() => setProfile({ hidden_tabs: on ? [...hidden, href] : hidden.filter((h) => h !== href) })}
              className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
                on ? "border-accent bg-hover font-medium" : "border-line text-muted line-through decoration-1"
              } ${fixed ? "cursor-default opacity-60" : ""}`}
            >
              <TabIcon size={14} />
              {label}
              {on && !fixed && <Check size={13} />}
            </button>
          );
        })}
      </div>
    </Row>
  );
}
