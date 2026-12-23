"use client";

/** What you're on now and what you finished, as a timeline: next to the poster, in a study room and in focus mode. */
import { Check, Clock, Target, X } from "lucide-react";
import { RoomTaskPicker } from "../social/RoomTask";
import { Icon } from "../Icon";
import { useTimer } from "./TimerProvider";
import { TimerCourse } from "./TimerParts";
import { useRoomLook } from "../social/RoomLook";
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
  const [look] = useRoomLook();
  const small = look.timeline === "small";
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
      className={`relative z-10 flex shrink-0 items-center justify-center rounded-full text-white ring-surface ${
        small ? "h-[18px] w-[18px] ring-2" : "h-7 w-7 ring-4"
      } ${cls}`}
      style={{ background: bg }}
    >
      {children}
    </span>
  );
  return (
    <div className="min-w-0">
      <div className={`flex items-baseline justify-between ${small ? "mb-2" : "mb-3"}`} data-timeline={look.timeline}>
        <span className={`font-semibold tracking-wide text-muted uppercase ${small ? "text-[11px]" : "text-xs"}`}>
          {room ? t("This session") : t("Today")}
        </span>
        {r.done.length > 0 && (
          <span className={`text-muted ${small ? "text-xs" : "text-sm"}`}>
            <b className={`text-text tabular-nums ${small ? "font-semibold" : "text-base"}`}>{formatMinutes(total)}</b>{" "}
            {t("done")}
          </span>
        )}
      </div>
      <ol className="relative">
        <span
          className={`absolute rounded-full bg-line ${small ? "top-2 bottom-2 left-[8.5px] w-px" : "top-3 bottom-3 left-[13px] w-0.5"}`}
          aria-hidden
        />
        <li className={`relative flex ${small ? "gap-2.5 pb-3" : "gap-3 pb-5"}`}>
          {r.task
            ? dot(
                cur ? tagFg(cur.color) : "var(--accent)",
                <Clock size={small ? 10 : 14} />,
                r.away || !counting ? "" : "room-dot-now",
              )
            : dot("var(--hover)", <Target size={small ? 10 : 14} className="text-muted" />)}
          <div className="min-w-0 flex-1">
            <div
              className={`mb-1 font-semibold tracking-wide text-muted uppercase ${small ? "text-[10px] leading-[18px]" : "text-[11px]"}`}
            >
              {r.task ? (r.away ? t("Now · paused for your break") : t("Now")) : t("Up next")}
            </div>
            {r.task ? (
              <div
                key={r.task.itemId}
                className={`room-now-card border border-line bg-surface ${small ? "rounded-lg p-2" : "rounded-xl p-3 shadow-sm"}`}
              >
                <div className={`flex gap-2 ${small ? "items-center" : "items-start"}`}>
                  {cur && <Icon value={cur.icon} size={small ? 14 : 18} className={small ? "" : "mt-0.5"} />}
                  <div className="min-w-0 flex-1">
                    {!small && <div className="truncate text-xs text-muted">{cur?.name}</div>}
                    <div className={`truncate ${small ? "text-sm font-medium" : "font-semibold"}`} title={r.task.label}>
                      {short(r.task)}
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums ${small ? "text-sm font-semibold" : "text-xl font-bold"} ${r.away ? "text-muted" : ""}`}
                  >
                    {clock(r.taskSeconds)}
                  </span>
                </div>
                <div className={`flex items-center ${small ? "mt-1.5 gap-1.5" : "mt-2.5 gap-2"}`}>
                  <Tip wide label={t("Done with it: ticks it off and saves the time it took. Then pick the next one.")}>
                    <button
                      className={`btn btn-primary ${small ? "h-6 py-0 text-xs" : "py-1 text-sm"}`}
                      onClick={r.completeTask}
                    >
                      <Check size={small ? 12 : 14} /> {t("Complete")}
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
                      <RoomTaskPicker plain pickOnly small={small} showDone={false} />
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
                <RoomTaskPicker plain small={small} showDone={false} />
                {/* On your own you can also just study for a course. */}
                {!room && (
                  <label className={`mt-2 flex items-center gap-2 text-muted ${small ? "text-xs" : "text-sm"}`}>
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
            <li
              key={d.at + ":" + i}
              className={`room-done-item group relative flex items-center last:pb-0 ${small ? "gap-2.5 pb-1.5" : "gap-3 pb-3"}`}
            >
              {dot(c ? tagFg(c.color) : "var(--st-ready)", <Check size={small ? 10 : 14} strokeWidth={3} />)}
              <div className={`flex min-w-0 flex-1 items-center gap-2 ${small ? "text-[13px]" : "text-sm"}`}>
                {c && <Icon value={c.icon} size={small ? 12 : 14} />}
                <span className={`min-w-0 flex-1 truncate ${small ? "" : "font-medium"}`} title={d.label}>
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
                <span
                  className={`w-14 shrink-0 text-xs tabular-nums ${small ? "text-right text-muted" : "rounded-md bg-hover py-0.5 text-center font-semibold"}`}
                >
                  {d.minutes ? formatMinutes(d.minutes) : t("< 1 min")}
                </span>
              </div>
            </li>
          );
        })}
        {r.done.length === 0 && (
          <li className={`text-muted ${small ? "pl-7 text-xs" : "pl-10 text-sm"}`}>
            {t("What you complete here lines up below.")}
          </li>
        )}
      </ol>
    </div>
  );
}
