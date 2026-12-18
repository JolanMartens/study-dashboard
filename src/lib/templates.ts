import type { CourseLayout, Profile, WidgetType, WidgetZone } from "./types";
import { t } from "@/lib/i18n";

/** Starter layouts new users can pick (and anyone can apply again from Settings). */
export interface Template {
  id: string;
  name: string;
  description: string;
  widgets: { type: WidgetType; zone?: WidgetZone; config?: Record<string, unknown> }[];
  profile: Partial<Profile> & { course_layout?: CourseLayout };
}

export const TEMPLATES: Template[] = [
  {
    id: "student",
    name: t("University student"),
    description: t("Classes, exam plan and a focus timer next to your courses."),
    widgets: [
      { type: "classes" },
      { type: "todayplan" },
      { type: "exams", config: { count: 3 } },
      { type: "pomodoro" },
      { type: "countdown", config: { useTerm: true } },
      { type: "progress", config: { title: t("Progress") } },
    ],
    profile: { course_layout: "grid2", left_bar: false, top_bar: false, bottom_bar: false },
  },
  {
    id: "focus",
    name: t("Deep focus"),
    description: t("Timer, focus sounds, a daily goal and your streak. Fewer distractions."),
    widgets: [{ type: "pomodoro" }, { type: "ambient" }, { type: "goal" }, { type: "streak" }, { type: "weekly" }],
    profile: { course_layout: "list", density: "comfortable", left_bar: false, top_bar: false, bottom_bar: false },
  },
  {
    id: "together",
    name: t("Study with friends"),
    description: t("See who's studying, the week's ranking, habits and your streak."),
    widgets: [{ type: "friends" }, { type: "pomodoro" }, { type: "streak" }, { type: "habits" }, { type: "weekly" }],
    profile: { course_layout: "grid2", left_bar: false, top_bar: false, bottom_bar: false },
  },
  {
    id: "minimal",
    name: t("Minimal"),
    description: t("Just a semester countdown, quick links and your progress."),
    widgets: [
      { type: "countdown", config: { useTerm: true } },
      { type: "links", config: { items: [] } },
      { type: "progress", config: { title: t("Progress") } },
    ],
    profile: { course_layout: "grid2", density: "comfortable", left_bar: false, top_bar: false, bottom_bar: false },
  },
];

export const START_TOUR_EVENT = "tour:start";
