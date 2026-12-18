import { Columns3, LayoutGrid, LayoutList, LayoutPanelLeft } from "lucide-react";
import type { CourseLayout } from "@/lib/types";
import { t } from "@/lib/i18n";

export const COURSE_LAYOUTS: {
  id: CourseLayout;
  label: string;
  icon: React.ElementType;
}[] = [
  { id: "list", label: t("List"), icon: LayoutList },
  { id: "grid2", label: t("2 columns"), icon: LayoutGrid },
  { id: "grid3", label: t("3 columns"), icon: Columns3 },
  {
    id: "masonry",
    label: t("Masonry (cards pack together)"),
    icon: LayoutPanelLeft,
  },
];

export const LAYOUT_CLASS: Record<CourseLayout, string> = {
  list: "grid grid-cols-1 gap-5",
  grid2: "grid grid-cols-1 gap-5 lg:grid-cols-2",
  grid3: "grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3",
  masonry: "columns-1 gap-5 lg:columns-2 2xl:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid",
};

export function courseLayoutOf(p: { course_layout?: CourseLayout; course_columns?: number } | null): CourseLayout {
  if (p?.course_layout) return p.course_layout;
  return p?.course_columns === 1 ? "list" : p?.course_columns === 3 ? "grid3" : "grid2";
}
