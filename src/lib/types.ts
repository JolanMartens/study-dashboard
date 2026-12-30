export type TaskStatus = "todo" | "active" | "done";
export type Priority = "urgent" | "high" | "normal" | "low";
export type ChapterStatus = "todo" | "active" | "ready" | "mastered";
/** "sport": exercise and training. Tasks and planner items with it never count toward your study stats. */
export type ContextType = "academic" | "personal" | "project" | "sport";
export type Period = "s1" | "s2" | "year";
export type TermKind = "s1" | "s2" | "custom";
export type WidgetType =
  | "image"
  | "countdown"
  | "links"
  | "progress"
  | "checklist"
  | "pomodoro"
  | "streak"
  | "weekly"
  | "goal"
  | "notes"
  | "quote"
  | "timeline"
  | "slideshow"
  | "clock"
  | "weather"
  | "embed"
  | "habits"
  | "reading"
  | "ambient"
  | "lofi"
  | "spotify"
  | "todayplan"
  | "exams"
  | "friends"
  | "studying"
  | "classes"
  | "panic"
  | "water"
  | "courses";

/** Where a widget sits: on the dashboard, in My Day's own sidebar, or above or under the timeline in focus mode. */
export type WidgetZone = "right" | "left" | "top" | "bottom" | "day" | "focustop" | "focus";
export const isFocusZone = (z: WidgetZone | undefined) => z === "focus" || z === "focustop";
export type CourseLayout = "list" | "grid2" | "grid3" | "masonry";

export type Repeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";
export type NamedColor = "gray" | "brown" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | "red";
/** One of the theme's named colors, or your own color as "#rrggbb". */
export type TagColor = NamedColor | `#${string}`;

/** Is "Share my progress with friends" on? It is unless you switched it off yourself. */
export const isSharing = (p: { share_profile?: boolean } | null | undefined) => !!p && p.share_profile !== false;

/** Whether friends see your upcoming exam dates (only while you share your progress at all). On unless you switched it off. */
export const isSharingExams = (p: { share_exams?: boolean } | null | undefined) => !!p && p.share_exams !== false;

/** Your own look for study rooms (the gear in the room). */
export interface RoomLook {
  design?: "new" | "classic";
  /** The colored block behind the timer (new design). */
  block?: boolean;
  /** The size of the timeline with what you're on and what you finished. */
  timeline?: "small" | "large";
}

export interface Profile {
  theme: string;
  /** App language. Missing means English. */
  language?: "en" | "nl";
  /** Friends tab */
  /** Share my progress with friends. On unless you switched it off (undefined counts as on). */
  share_profile?: boolean;
  friends?: string[];
  font?: string;
  icon_weight?: "regular" | "bold";
  active_term_id: string | null;
  course_columns: number;
  /** Dashboard layout */
  course_layout?: CourseLayout;
  density?: "comfortable" | "compact";
  left_bar?: boolean;
  top_bar?: boolean;
  bottom_bar?: boolean;
  right_width?: number;
  left_width?: number;
  /** Exam planner: names of the parts of a day (1 to 4), and the first day to plan from. */
  plan_slots?: string[];
  plan_from?: string | null;
  /** @deprecated use plan_rest_days */
  plan_weekends?: boolean;
  /** Weekdays with no studying (0 = Sunday … 6 = Saturday), and single dates off. */
  plan_rest_days?: number[];
  plan_rest_dates?: string[];
  /** Exam planner look and Auto-fill options (all default to on, except hiding weekends). */
  plan_exam_fill?: boolean;
  plan_exam_border?: boolean;
  plan_review_day?: boolean;
  plan_hide_weekends?: boolean;
  plan_dim_done?: boolean;
  /** Plan settings: estimated time on planner blocks (picker, badges, day totals). Default on. */
  plan_est?: boolean;
  /** Plan settings: time estimates per chapter (to ready and to master) and progress in time. Default off. */
  adv_time?: boolean;
  /** With adv_time: show course progress in chapters or in estimated time. Default chapters. */
  progress_unit?: "chapters" | "time" | null;
  /** What the exam planner works with. Default: chapters. */
  plan_what?: "chapters" | "lessons" | "both";
  /** My Day: show tasks this many days before they're due (-1 = never). Default 1. */
  day_tasks?: number;
  /** My Day: move unfinished week planner blocks from earlier days to today. */
  day_rollover?: boolean;
  /** My Day: how today's progress is drawn. Default: segments. */
  day_progress?: "simple" | "segments" | "liquid" | "stack" | "bunny";
  /** Color of the bunny's meadow: plain green or the theme accent. */
  /** Color of the animal's bar and grass: green, the theme accent, or your own hex color. ("off" is from before day_grass_off.) */
  day_grass?: string | null;
  /** Hide the grass when you're done (keeps a plain full bar). */
  day_grass_off?: boolean | null;
  /** Which list course cards open on: chapters (exam time) or lessons (during the year). */
  course_tab?: "chapters" | "lessons" | null;
  /** Name shown in the app and to friends, instead of the one from your login. */
  display_name?: string | null;
  /** Small profile picture (data URL), instead of the one from your login. */
  photo?: string | null;
  /** Parts of the day in the My Day week planner. Empty: same as the exam planner. */
  week_slots?: string[] | null;
  /** Which animal pulls the bar in the "Animal" progress style. */
  day_animal?: "bunny" | "dachshund" | "piggy" | "reindeer" | "fish" | null;
  /** Week planner: the To plan panel is open (default closed). */
  day_toplan?: boolean;
  /** My Day opens on this tab when set (the pin next to Today | Planner). */
  day_tab_pin?: "day" | "planner" | null;
  /** My Day sidebar: the dashboard's right sidebar, its own widgets, or none. */
  day_sidebar?: "dashboard" | "own" | "none";
  /** Week planner: also show the exam plan's blocks (dashed, read-only placement). Default off. */
  week_exam_plan?: boolean;
  /** Week planner: week or month view. */
  week_view?: "week" | "month";
  /**
   * Planner calendar density (exam planner / week planner). Compact: one-line blocks, at most 3 per day.
   * Standard (default): names cut off with "…", every block. Full: names wrap.
   */
  plan_density?: CalDensity;
  week_density?: CalDensity;
  /** @deprecated replaced by plan_density / week_density ("compact") */
  plan_compact?: boolean;
  week_compact?: boolean;
  /** New and untouched courses show lessons too. */
  lessons_default?: boolean;
  /** Add lessons from your timetable automatically. */
  lessons_from_timetable?: boolean;
  /** Exam day color; null means the theme accent. */
  plan_exam_color?: TagColor | null;
  /** Show your upcoming exam dates to friends on the Friends tab. On unless you switched it off (undefined counts as on). */
  share_exams?: boolean;
  /** When this account accepted the privacy policy (GDPR record of consent). */
  privacy_accepted_at?: string;
  /** Id of your private widget link (Settings > Phone widget); empty while the link is off. */
  widget_link?: string | null;
  /** Codes of courses you shared, so deleting your account can remove them too. */
  shared_codes?: string[];
  /** Timetable: classes you typed in, calendar links you subscribed to, and display options. */
  timetable?: ClassEntry[];
  timetable_feeds?: TimetableFeed[];
  timetable_weekend?: boolean;
  /** Calendar event title (see linkKey) to course id; null means 'not a course'. */
  timetable_links?: Record<string, string | null>;
  /** Set for new accounts until they finish (or skip) the welcome and tour. */
  onboarding_pending?: boolean;
  /** Christmas themes: gently falling snow (default on). */
  snow?: boolean;
  /** Christmas themes: "12 days to Christmas" in the top bar (default on). */
  xmas_countdown?: boolean;
  /** When a focus block or the stopwatch ends: a window to correct the time (default on). */
  session_review?: boolean;
  /** In that window, also rate how well you studied (0-100%). Default on. */
  session_efficiency?: boolean;
  /**
   * The QR code for app blockers opens by itself on a break and when you stop (AutoBreakQr). Missing: never asked,
   * so the popup asks the next time you open it.
   */
  break_qr_auto?: boolean;
  /** Focus mode got its first widget (the sounds), so it isn't added again once you remove it. */
  focus_widgets?: boolean;
  /** Same for the "Studying now" widget above the timeline. */
  focus_studying?: boolean;
  /** Focus timer lengths when you have no focus timer widget (the widget's own settings win). */
  timer?: WidgetConfigs["pomodoro"];
  /** How study rooms look for you. Without it: the new design, with the small timeline. */
  room_look?: RoomLook;
  /** Pressed "Got it" on the note about the new study room design. */
  room_look_seen?: boolean;
  /** Saw the popup about the study history in My Day (or opened it already). New accounts start with it on. */
  history_seen?: boolean;
  /** Saw the popup about the day recap on the Stats page. New accounts start with it on. */
  recap_seen?: boolean;
  /** Signed up for the Kairos test with this address (the sign-up itself is kairos_testers/{uid}, see lib/kairos.ts). */
  kairos_email?: string | null;
  /** Saw the popup with the install link. */
  kairos_seen?: boolean;
  /** The site's owner only: the install link they sent last on /kairos. */
  kairos_link?: string;
  /** The study room you are in (Friends tab). */
  room_code?: string | null;
  /** Friends you quick-invited to your current room (shown to them through your public profile). */
  room_invite?: { code: string; name: string; to: string[] } | null;
  /** Saved layouts of the dashboard and My Day together ("Exam period", "Normal week"). */
  layout_presets?: LayoutPreset[];
  /** The preset you switched to last. */
  layout_preset_active?: string | null;
  /** Top bar tabs you turned off in Settings (their paths, like "/timetable"). */
  hidden_tabs?: string[];
  /**
   * Phone notifications (Settings > Notifications). The devices that get them, and what they get.
   * scripts/notify/send.mjs reads these and sends the pushes; push_on tells it this profile has any.
   */
  push_subs?: PushSub[];
  push_on?: boolean;
  /** Asked for a test push from the server (Settings > Notifications); the sender clears it once sent. */
  push_test?: boolean;
  /** Morning overview of today: on (default once notifications are on) and when ("07:30", local time). */
  notify_morning?: boolean;
  notify_morning_at?: string;
  /** Tasks and to-dos coming up: on, how many days before the due date (0 = on the day), and at what time. */
  notify_due?: boolean;
  notify_due_days?: number;
  notify_due_at?: string;
  /** Your time zone (like "Europe/Brussels"), so notifications come at your local time. */
  tz?: string;
}

/** One device's push subscription (what the browser gives us when you allow notifications). */
export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  /** A short device name to recognize it by ("iPhone", "Android", "Mac"). */
  device: string;
  added: string;
}

/** Layout settings a preset remembers. */
export const PRESET_PROFILE_KEYS = [
  "course_layout",
  "course_columns",
  "density",
  "left_bar",
  "top_bar",
  "bottom_bar",
  "right_width",
  "left_width",
  "course_tab",
  "day_sidebar",
  "day_progress",
  "day_animal",
  "week_view",
] as const satisfies readonly (keyof Profile)[];

/** A saved layout: every widget (dashboard and My Day) and the layout settings. */
export interface LayoutPreset {
  id: string;
  name: string;
  widgets: {
    id: string;
    type: WidgetType;
    zone?: WidgetZone;
    config: Record<string, unknown>;
    w?: number;
    h?: number;
    sort: number;
  }[];
  profile: Partial<Pick<Profile, (typeof PRESET_PROFILE_KEYS)[number]>>;
  saved_at: string;
}

/** A weekly class on the timetable (typed in by hand). */
export interface ClassEntry {
  id: string;
  title: string;
  course_id?: string | null;
  /** 1 = Monday … 7 = Sunday */
  weekday: number;
  start: string; // HH:MM
  end: string; // HH:MM
  location?: string;
  kind?: ClassKind;
  color?: TagColor;
}
export type ClassKind = "lecture" | "lab" | "exercise" | "other";

/** A calendar link (iCal / .ics, for example from TimeEdit) shown on the timetable. */
export interface TimetableFeed {
  id: string;
  name: string;
  url: string;
  color: TagColor;
  hidden?: boolean;
}

export interface Context {
  id: string;
  name: string;
  type: ContextType;
  icon: string;
  color: TagColor;
  sort: number;
}

export interface Year {
  id: string;
  name: string;
  sort: number;
}

export interface Term {
  id: string;
  year_id: string;
  name: string;
  kind: TermKind;
  start_date: string | null;
  end_date: string | null;
  /** Only for custom periods (e.g. resits): which courses it contains. */
  course_ids?: string[];
  sort: number;
}

export interface Course {
  id: string;
  year_id: string;
  name: string;
  icon: string;
  color: TagColor;
  period: Period;
  note: string;
  /** Card folded down to its header on the dashboard. */
  collapsed?: boolean;
  /** Show lessons next to chapters. Missing means your default (Profile.lessons_default). */
  track_lessons?: boolean | null;
  /** Always open this course on chapters or lessons, whatever the dashboard switch says. */
  pin_tab?: "chapters" | "lessons" | null;
  /** The code this course was shared under (one per course; a copy, not a live link). */
  share_code?: string | null;
  /** Lessons from the timetable were added up to this day (YYYY-MM-DD). */
  lessons_synced_until?: string | null;
  sort: number;
}

/** "ongoing": you started on it (set by hand). */
export type LessonStatus = "todo" | "ongoing" | "done" | "reviewed";

/** One lesson (les) of a course, to keep up during the year. Chapters are what you plan for the exam. */
export interface Lesson {
  id: string;
  course_id: string;
  title: string;
  /** Day and month only ("MM-DD"), or empty. */
  date?: string | null;
  status: LessonStatus;
  /** Chapters this lesson covers. A chapter can be in several lessons and a lesson can cover several chapters. */
  chapter_ids?: string[];
  /** Added from the timetable. */
  auto?: boolean;
  /** When the status last moved forward (for the daily goal widget). */
  status_at?: string;
  sort: number;
}

export interface Chapter {
  id: string;
  course_id: string;
  title: string;
  status: ChapterStatus;
  /** When the status last changed (for the daily goal widget). */
  status_at?: string;
  /** Advanced time keeping: minutes you think it takes to get it ready, and the extra minutes to master it. */
  est_ready?: number | null;
  est_master?: number | null;
  sort: number;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  context_id: string | null;
  course_id: string | null;
  priority: Priority;
  due_date: string | null;
  /** Recurring tasks: when marked done, the next one is created automatically. */
  repeat?: Repeat;
  sort: number;
  completed_at: string | null;
  created_at: string;
}

/** One finished focus (Pomodoro) session. */
export interface Session {
  id: string;
  course_id: string | null;
  minutes: number;
  date: string; // YYYY-MM-DD, local
  ended_at: string;
  /** How well you studied, 0-100 (your own rating when the session ended). Missing if you didn't rate it. */
  efficiency?: number | null;
  /** Set when the timer was started from a planned chapter or lesson (the play button in My Day). */
  chapter_id?: string | null;
  lesson_id?: string | null;
  /** Added by hand afterwards ("Add time" in My Day): the day is right, the hour in ended_at isn't. */
  added?: boolean;
  /** The rest of a session that ran past midnight: its first part is on an earlier day. */
  continued?: boolean;
  /** When you were studying, without the pauses: start, end, start, end, … (ms). Older sessions don't have it. */
  runs?: number[];
  /** Breaks you took after this session: start, end, … (ms). Only for the recaps, they never count as study time. */
  breaks?: number[];
  sort: number;
}

/** What a running timer is tied to: a planned block in My Day, with its chapter or lesson (if any). */
export interface SessionLink {
  /** The planned block or task it was started from. */
  itemId: string;
  courseId: string | null;
  chapterId?: string | null;
  lessonId?: string | null;
  /** Shown in the top bar and the review window, e.g. "Math · Chapter 2". */
  label: string;
}

/** A stored picture (used by the slideshow widget; one per document to stay under Firestore's size limit). */
export interface StoredImage {
  id: string;
  dataUrl: string;
  sort: number;
}

export type GoalMetric =
  | "focus_minutes"
  | "pomodoros"
  | "tasks_done"
  | "chapters_up"
  | "chapters_mastered"
  | "lessons_up"
  | "study_up"
  | "myday_done"
  | "anything_done";

export type LinkAlign = "fill" | "left" | "center" | "right";

export interface LinkItem {
  id: string;
  label: string;
  url: string;
  icon: string;
}
export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WidgetConfigs {
  image: {
    dataUrl?: string;
    url?: string;
    rotate?: boolean;
    /** With rotate: which side gets the thick part of the frame (default the bottom). */
    thick?: "bottom" | "left" | "right";
    /** Image width as a percentage of the widget (default 100). */
    width?: number;
    align?: "left" | "center" | "right";
  };
  countdown: {
    title?: string;
    /** Colors are a hex value or a theme color like "var(--accent)" (follows the theme). */
    bg?: string;
    /** Optional second background color for a gradient. */
    bg2?: string;
    color?: string;
    /** Small text (title, "weeks", dates); default: the number color, a bit faded. */
    label?: string;
    bar?: string;
    track?: string;
    barStyle?: "weeks" | "solid";
    border?: boolean;
    useTerm?: boolean; // use the selected semester's dates
    /** What it counts down to (default: the semester, or custom dates when useTerm is off). */
    target?: "term" | "exam" | "custom";
    /** With target "exam": which exam; missing means always the next one. */
    examId?: string | null;
    start?: string;
    end?: string;
  };
  links: { title?: string; items?: LinkItem[]; align?: LinkAlign };
  courses: { title?: string };
  progress: { title?: string; show?: "chapters" | "lessons" | "both" };
  checklist: {
    title?: string;
    items?: ChecklistItem[];
    /** Untick everything at the start of each day (a daily routine). */
    resetDaily?: boolean;
    /** The day the items were last unticked by resetDaily. */
    resetOn?: string;
    /** Hide ticked items instead of striking them through. */
    hideDone?: boolean;
  };
  pomodoro: { focus?: number; short?: number; long?: number; rounds?: number; sound?: boolean };
  streak: {
    title?: string;
    minMinutes?: number;
    countTasks?: boolean;
    /** Show your longest streak too (default on). */ showBest?: boolean;
  };
  weekly: {
    title?: string;
    weeks?: number;
    /** A weekly target in minutes; shows a bar toward it. */
    target?: number;
    /** Bars per course (default) or per day of the week. */
    view?: "courses" | "days";
  };
  goal: {
    title?: string;
    metric?: GoalMetric;
    target?: number;
    color?: TagColor;
    days?: number[]; // 0 = Sunday … 6 = Saturday; goal only counts on these days
    showWeek?: boolean;
  };
  notes: { title?: string; text?: string };
  quote: { kind?: "quotes" | "tips" | "both"; custom?: string[] };
  timeline: {
    title?: string;
    days?: number;
    includeDone?: boolean;
    /** Exams on the line too (default on). */ showExams?: boolean;
  };
  slideshow: { imageIds?: string[]; seconds?: number; fit?: "cover" | "contain" };
  clock: { hour12?: boolean; seconds?: boolean; showDate?: boolean };
  weather: { place?: string; lat?: number; lon?: number; unit?: "c" | "f" };
  embed: { url?: string; height?: number; title?: string };
  habits: { title?: string; habits?: Habit[]; log?: Record<string, string[]>; days?: number };
  reading: { title?: string; books?: Book[]; showFinished?: boolean };
  ambient: { title?: string };
  lofi: { title?: string };
  /** Spotify's own player. Mini 80px, Compact 152px (default) or Next up 352px (with the song list). */
  spotify: {
    url?: string;
    title?: string;
    style?: "mini" | "compact" | "full" | "bar" | "cover" | "vinyl";
    /** "account": log in with Spotify and control what's playing on any device. Missing: a Spotify link. */
    source?: "link" | "account";
    /** Account mode, compact: everything on one row, for small places like focus mode. */
    compact?: boolean;
  };
  todayplan: { title?: string; showTomorrow?: boolean };
  exams: { title?: string; count?: number; /** Room and time under each exam (default on). */ showDetails?: boolean };
  /** Empty or missing examIds means just the next exam. */
  panic: {
    title?: string;
    examIds?: string[];
    /** Mood scale (default) or the half-circle gauge. */
    style?: "scale" | "gauge";
    /** Advanced time keeping: count in chapters (default) or estimated time. */
    unit?: "chapters" | "time";
  };
  friends: { title?: string; count?: number };
  /** Compact: only the pictures of who's studying. */
  studying: { title?: string; compact?: boolean };
  classes: { title?: string; showTomorrow?: boolean };
  water: {
    title?: string;
    /** How it looks (default "glass"). */
    style?: "glass" | "bar" | "drops" | "wave";
    /** Glasses per day (default 8). */
    goal?: number;
    /** Ml in a glass (default 250). */
    size?: number;
    /** Glasses per day, by date. */
    log?: Record<string, number>;
    /** Remind you while you study (default on), after this many minutes of studying (default 30). */
    remind?: boolean;
    every?: number;
    /** Your own text for the reminder. */
    message?: string;
    /** A soft sound with it (default on). */
    sound?: boolean;
    /** No more reminders today once you reach your goal (default on). */
    stopAtGoal?: boolean;
  };
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: TagColor;
  /** Times a week you want to do it. Missing or 7: every day. */
  goal?: number;
  /** The day it was added (YYYY-MM-DD); stats count from here. Missing on older habits: their first tick. */
  created?: string;
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  page: number;
  total: number;
  status: "reading" | "finished";
  color: TagColor;
  finished_at?: string;
}

export interface Widget<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  config: WidgetConfigs[T];
  zone?: WidgetZone;
  /** Size set by dragging the corner (px). Width only applies in the top and bottom bars. */
  w?: number;
  h?: number;
  sort: number;
}

/** An exam on the Exams tab. */
export interface Exam {
  id: string;
  course_id: string | null;
  title?: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  location?: string;
  sort: number;
}

/** One planned study block on the exam schedule. */
export type CalDensity = "compact" | "standard" | "full";

export interface PlanBlock {
  id: string;
  date: string; // YYYY-MM-DD
  slot: number; // index into Profile.plan_slots
  course_id: string | null;
  chapter_id: string | null;
  /** Set when the block is about a lesson instead of a chapter. */
  lesson_id?: string | null;
  /** Set when the block is a task you dragged onto the planner; ticking it finishes the task. */
  task_id?: string | null;
  /** "week" for the week planner (My Day); missing for the exam planner. */
  plan?: "week";
  /** "sport": exercise you planned. Never counts toward your study stats. */
  kind: "study" | "review" | "custom" | "sport";
  text?: string;
  /** Sport blocks: a description and an icon (emoji or icon id). */
  note?: string;
  icon?: string;
  /** How long you think it will take, in minutes. */
  est?: number | null;
  done: boolean;
  /** The status its chapter or lesson gets when you tick this block off. Missing: one step further. */
  goal?: ChapterStatus | LessonStatus | null;
  /** The chapter's status before this block was ticked off, so un-ticking can put it back. */
  prev_status?: ChapterStatus | LessonStatus | null;
  sort: number;
}
