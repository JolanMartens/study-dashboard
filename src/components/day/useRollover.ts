import { useEffect, useRef } from "react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import { isWeekBlock } from "@/components/planner/PlanGrid";

/** Rolls unfinished week planner blocks from the last two weeks over to today (if turned on). */
export function useRollover() {
  const { blocks, profile, update } = useData();
  const today = todayISO();
  const rolled = useRef(false);
  useEffect(() => {
    if (rolled.current || !profile?.day_rollover) return;
    rolled.current = true;
    const since = addDays(today, -14);
    blocks
      .filter((b) => isWeekBlock(b) && !b.done && b.date < today && b.date >= since)
      .forEach((b) => update("blocks", b.id, { date: today }));
  }, [profile?.day_rollover, blocks, today, update]);
}
