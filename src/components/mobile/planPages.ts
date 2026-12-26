import type { Profile } from "@/lib/types";
import { tabShown } from "../navItems";
import { t } from "@/lib/i18n";

/** The pages under the Plan tab on phones, without the ones you turned off in Settings. */
export const planPages = (profile: Profile | null | undefined) =>
  [
    { href: "/day", label: t("Planner") },
    { href: "/timetable", label: t("Classes") },
    { href: "/exams", label: t("Exams") },
  ].filter((p) => tabShown(profile, p.href));
