import { useData } from "@/lib/data";
import { sportColor } from "@/components/planner/SportDialog";
import type { ProgressItem } from "./DayProgress";
import { isItemDone, type DayItem } from "./useDayItems";
import { t } from "@/lib/i18n";

/** Today's items as the progress bar wants them: each in the color of its course. */
export function useDayProgressItems(all: DayItem[]): ProgressItem[] {
  const { courses } = useData();
  return all.map((i) => {
    const courseId = i.kind === "block" ? i.block.course_id : i.task.course_id;
    const course = courses.find((c) => c.id === courseId);
    return {
      id: i.kind === "block" ? i.block.id : i.task.id,
      done: isItemDone(i),
      color: i.kind === "block" && i.block.kind === "sport" ? sportColor(i.block.icon) : (course?.color ?? null),
      label: i.kind === "block" && i.block.kind === "sport" ? i.block.text || t("Sport") : course?.name,
    };
  });
}
