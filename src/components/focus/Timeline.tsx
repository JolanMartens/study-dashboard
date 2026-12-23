"use client";

/** What you're on now and what you finished, as a timeline: next to the poster, in a study room and in focus mode. */
import { Check, Clock, Target, X } from "lucide-react";
import { RoomTaskPicker } from "../social/RoomTask";
import { Icon } from "../Icon";
import { useTimer } from "./TimerProvider";
import { TimerCourse } from "./TimerParts";
import { Tip } from "./Poster";
import { clock } from "./clock";
import { useData } from "@/lib/data";
import { tagFg } from "@/lib/constants";
import { formatMinutes } from "@/lib/stats";
import { dateLocale, t } from "@/lib/i18n";

function useCourse() {
  const { courses } = useData();
  return (id: string | null | undefined) => courses.find((c) => c.id === id);
}

const hhmm = (at: number) => new Date(at).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });

/** What you're on now at the top, then what you finished here, newest first, on one line of dots. */
export function Timeline() {
  const { flow: r, room, mode, stopwatch, running, state } = useTimer();
  const counting = mode === "stopwatch" ? stopwatch.running : running && state.phase === "focus";
  const { activeTerm, coursesForTerm } = useData();
  const course = useCourse();
  const short = (d: { label: string; courseId?: string | null }) => {
    const c = course(d.courseId);
    return c && d.label.startsWith(`${c.name} · `) ? d.label.slice(c.name.length + 3) : d.label;
  };
  const cur = r.task ? course(r.task.courseId) : undefined;
  const total = r.done.reduce((a, d) => a + d.minutes, 0);
  const dot = (bg: string, children: React.ReactNode, cls = "") => (
    <span
      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-surface ${cls}`}
      style={{ background: bg }}
    >
      {children}
    </span>
  );
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">
          {room ? t("This session") : t("Today")}
        </span>
        {r.done.length > 0 && (
          <span className="text-sm text-muted">
            <b className="text-base text-text tabular-nums">{formatMinutes(total)}</b> {t("done")}
          </span>
        )}
      </div>
      <ol className="relative">
        <span className="absolute top-3 bottom-3 left-[13px] w-0.5 rounded-full bg-line" aria-hidden />
        <li className="relative flex gap-3 pb-5">
          {r.task
            ? dot(
                cur ? tagFg(cur.color) : "var(--accent)",
                <Clock size={14} />,
                r.away || !counting ? "" : "room-dot-now",
              )
            : dot("var(--hover)", <Target size={14} className="text-muted" />)}
          <div className="min-w-0 flex-1">
            <div className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
              {r.task ? (r.away ? t("Now · paused for your break") : t("Now")) : t("Up next")}
            </div>
            {r.task ? (
              <div key={r.task.itemId} className="room-now-card rounded-xl border border-line bg-surface p-3 shadow-sm">
                <div className="flex items-start gap-2">
                  {cur && <Icon value={cur.icon} size={18} className="mt-0.5" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs text-muted">{cur?.name}</div>
                    <div className="truncate font-semibold" title={r.task.label}>
                      {short(r.task)}
                    </div>
                  </div>
                  <span className={`font-mono text-xl font-bold tabular-nums ${r.away ? "text-muted" : ""}`}>
                    {clock(r.taskSeconds)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <Tip wide label={t("Done with it: ticks it off and saves the time it took. Then pick the next one.")}>
                    <button className="btn btn-primary py-1 text-sm" onClick={r.completeTask}>
                      <Check size={14} /> {t("Complete")}
                    </button>
                  </Tip>
                  <Tip
                    wide
                    className="min-w-0 flex-1"
                    label={t(
                      "Go on with something else. This one isn't ticked off: its time is saved and you can pick it again later.",
                    )}
                  >
                    <div className="w-full min-w-0">
                      <RoomTaskPicker plain pickOnly showDone={false} />
                    </div>
                  </Tip>
                  <Tip
                    wide
                    align="right"
                    label={t("Stop working on this for now. Nothing is deleted or ticked off: its time is saved.")}
                  >
                    <button
                      className="icon-btn"
                      onClick={() => r.setTask(null)}
                      aria-label={t("Stop working on this (time so far is saved)")}
                    >
                      <X size={14} />
                    </button>
                  </Tip>
                </div>
              </div>
            ) : (
              <>
                <RoomTaskPicker plain showDone={false} />
                {/* On your own you can also just study for a course. */}
                {!room && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-muted">
                    <span className="shrink-0">{t("Or just study for")}</span>
                    <TimerCourse courses={coursesForTerm(activeTerm)} className="min-w-0 flex-1" />
                  </label>
                )}
              </>
            )}
          </div>
        </li>
        {r.done.map((d, i) => {
          const c = course(d.courseId);
          return (
            <li key={d.at + ":" + i} className="room-done-item group relative flex items-center gap-3 pb-3 last:pb-0">
              {dot(c ? tagFg(c.color) : "var(--st-ready)", <Check size={14} strokeWidth={3} />)}
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                {c && <Icon value={c.icon} size={14} />}
                <span className="min-w-0 flex-1 truncate font-medium" title={d.label}>
                  {short(d)}
                </span>
                {/* Undo and Continue show on hover, where the times are. */}
                <span className="hidden shrink-0 gap-1 group-hover:flex">
                  {d.task && (
                    <button
                      className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
                      onClick={() => r.continueDone(d.at)}
                      title={t("Work on it some more: it stays done, and the time adds to what it took so far")}
                    >
                      {t("Continue")}
                    </button>
                  )}
                  <button
                    className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-hover hover:text-text"
                    onClick={() => r.undoDone(d.at)}
                    title={t("Not done after all: put its status back and work on it again. The time stays saved.")}
                  >
                    {t("Undo")}
                  </button>
                </span>
                <span className="shrink-0 text-xs text-muted tabular-nums group-hover:hidden">{hhmm(d.at)}</span>
                <span className="w-14 shrink-0 rounded-md bg-hover py-0.5 text-center text-xs font-semibold tabular-nums">
                  {d.minutes ? formatMinutes(d.minutes) : t("< 1 min")}
                </span>
              </div>
            </li>
          );
        })}
        {r.done.length === 0 && (
          <li className="pl-10 text-sm text-muted">{t("What you complete here lines up below.")}</li>
        )}
      </ol>
    </div>
  );
}
