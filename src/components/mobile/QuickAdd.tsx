"use client";

/** The + in the tab bar: a new task (the usual one), something for the planner, or study time you forgot. */
import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { useData } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { addDays, slotsFor } from "@/lib/plan";
import { showToast } from "@/lib/toast";
import { AddTimeDialog } from "../day/AddTime";
import { AddPanel, PlanKindProvider } from "../planner/PlanGrid";
import { SportDialog } from "../planner/SportDialog";
import { Modal } from "../ui";
import { Chip, ChipRow, Segments } from "./kit";
import { TaskFields, type TaskDraft } from "./TaskSheet";
import { dateLocale, t } from "@/lib/i18n";

const EMPTY: TaskDraft = { priority: "normal", context_id: null, course_id: null, due_date: null, repeat: "none" };

export function QuickAdd({ onClose }: { onClose: () => void }) {
  const { insert, profile } = useData();
  const [kind, setKind] = useState<"task" | "plan" | "time">("task");
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState<TaskDraft>(EMPTY);
  const [date, setDate] = useState(todayISO);
  const [slot, setSlot] = useState(0);
  const [sport, setSport] = useState(false);
  const slots = slotsFor(profile, "week");

  if (kind === "time") return <AddTimeDialog date={todayISO()} onClose={onClose} />;
  if (sport) return <SportDialog date={date} slot={slot} onClose={onClose} />;

  const addTask = () => {
    if (!title.trim()) return;
    insert("tasks", { ...draft, title: title.trim(), status: "todo" });
    showToast(t("Task added"));
    onClose();
  };

  return (
    <Modal title={t("Add")} onClose={onClose}>
      <Segments
        value={kind}
        onChange={setKind}
        options={[
          ["task", t("Task")],
          ["plan", t("Plan a block")],
          ["time", t("Study time")],
        ]}
      />
      {kind === "task" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTask();
          }}
        >
          <div className="flex items-center gap-2">
            <input
              autoFocus
              enterKeyHint="done"
              className="app-title min-w-0 flex-1 bg-transparent text-xl! font-semibold outline-none placeholder:text-muted"
              placeholder={t("What do you need to do?")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg disabled:opacity-35"
              disabled={!title.trim()}
              aria-label={t("Add task")}
            >
              <ArrowUp size={21} strokeWidth={2.5} />
            </button>
          </div>
          <TaskFields value={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
        </form>
      ) : (
        <>
          <ChipRow>
            {Array.from({ length: 7 }, (_, i) => addDays(todayISO(), i)).map((d, i) => (
              <Chip key={d} on={d === date} onClick={() => setDate(d)}>
                {i === 0
                  ? t("Today")
                  : i === 1
                    ? t("Tomorrow")
                    : new Date(d + "T12:00").toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric" })}
              </Chip>
            ))}
          </ChipRow>
          {slots.length > 1 && (
            <div className="mt-2">
              <ChipRow>
                {slots.map((name, i) => (
                  <Chip key={i} on={i === slot} onClick={() => setSlot(i)}>
                    {name}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
          <div className="mt-2 -mx-1.5">
            <PlanKindProvider value="week">
              <AddPanel
                key={`${date}|${slot}`}
                date={date}
                slot={slot}
                close={onClose}
                onSport={() => setSport(true)}
              />
            </PlanKindProvider>
          </div>
        </>
      )}
    </Modal>
  );
}
