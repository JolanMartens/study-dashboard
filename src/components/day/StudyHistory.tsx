"use client";

/** Your whole study history as a timeline, newest day first, where you can correct or remove any of it. */
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ClockPlus, History, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useData } from "@/lib/data";
import { parseISO, todayISO } from "@/lib/dates";
import { addDays } from "@/lib/plan";
import { tagFg } from "@/lib/constants";
import { efficiencyColor, formatEst, formatMinutes } from "@/lib/stats";
import { showToast } from "@/lib/toast";
import type { Session, SessionLink } from "@/lib/types";
import { useHashOpen } from "@/lib/useHashOpen";
import { useIsPhone } from "@/lib/useIsPhone";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/ui";
import { efficiencyWord } from "@/components/focus/SessionReview";
import { useTimer } from "@/components/focus/TimerProvider";
import { EstPicker } from "@/components/planner/SportDialog";
import { TargetPicker } from "./AddTime";
import { dateLocale, t } from "@/lib/i18n";

/** Opens the history when you're already on My Day (from elsewhere the link is /day#history). */
const OPEN_EVENT = "day:history";
/** Days shown at first, and added with each "Show more". */
const PAGE = 21;
const QUICK = [15, 30, 60, 120];

/** The button in My Day, next to "Add time". Just the icon on phones. */
export function HistoryButton() {
  const { profile, setProfile } = useData();
  const [open, setOpen] = useState(false);
  const show = () => {
    setOpen(true);
    // Found it: no need for the popup about it any more.
    if (!profile?.history_seen) setProfile({ history_seen: true });
  };
  useHashOpen("history", show);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);
  return (
    <>
      <button
        className="btn whitespace-nowrap max-md:h-9 max-md:w-9 max-md:justify-center max-md:rounded-full! max-md:border-transparent max-md:p-0! max-md:shadow-[var(--card-shadow)]"
        onClick={show}
        title={t("See, edit or remove the time you studied")}
        aria-label={t("Study history")}
      >
        <History size={14} /> <span className="max-md:hidden">{t("History")}</span>
      </button>
      {open && <StudyHistoryDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function dayLabel(date: string) {
  const today = todayISO();
  if (date === today) return t("Today");
  if (date === addDays(today, -1)) return t("Yesterday");
  return parseISO(date).toLocaleDateString(dateLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  });
}
const clock = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** What a session was for: its course, and its chapter or lesson if it had one. */
function useSessionLabel() {
  const { courses, chapters, lessons } = useData();
  return (s: Session) => {
    const course = courses.find((c) => c.id === s.course_id);
    const part =
      (s.chapter_id && chapters.find((c) => c.id === s.chapter_id)?.title) ||
      (s.lesson_id && lessons.find((l) => l.id === s.lesson_id)?.title) ||
      null;
    return { course, part, name: course?.name ?? (s.course_id ? t("Deleted course") : t("No course")) };
  };
}

function StudyHistoryDialog({ onClose }: { onClose: () => void }) {
  const { sessions, courses, remove } = useData();
  const [courseId, setCourseId] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const label = useSessionLabel();

  const used = useMemo(() => {
    const ids = new Set(sessions.map((s) => s.course_id));
    return courses.filter((c) => ids.has(c.id));
  }, [sessions, courses]);
  const { days, total } = useMemo(() => {
    const perDay = new Map<string, Session[]>();
    let total = 0;
    for (const s of sessions) {
      if (courseId && s.course_id !== courseId) continue;
      total += s.minutes;
      const list = perDay.get(s.date);
      if (list) list.push(s);
      else perDay.set(s.date, [s]);
    }
    const days = [...perDay]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, list]) => ({
        date,
        minutes: list.reduce((n, s) => n + s.minutes, 0),
        // Newest first; time added by hand has no real hour, so it goes last.
        list: list.sort((a, b) => Number(!!a.added) - Number(!!b.added) || b.ended_at.localeCompare(a.ended_at)),
      }));
    return { days, total };
  }, [sessions, courseId]);
  const edited = sessions.find((s) => s.id === editing);

  return (
    <>
      <Modal title={t("Study history")} onClose={onClose} width={600}>
        {sessions.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            {t("Nothing here yet. Start a timer or add time, and it shows up here.")}
          </p>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-3">
              <select
                className="input min-w-0 flex-1 py-1.5 text-sm"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setShown(PAGE);
                }}
                aria-label={t("Course")}
              >
                <option value="">{t("All courses")}</option>
                {used.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="shrink-0 text-sm text-muted">
                {t("{time} in total", { time: formatMinutes(total) })}
              </span>
            </div>
            <div className="flex flex-col gap-5">
              {days.slice(0, shown).map((d) => (
                <section key={d.date}>
                  <div className="mb-1 flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold first-letter:uppercase">{dayLabel(d.date)}</h3>
                    <span className="shrink-0 text-xs font-medium text-muted tabular-nums">
                      {formatMinutes(d.minutes)}
                    </span>
                  </div>
                  <ul className="ml-1.5 border-l-2 border-line">
                    {d.list.map((s) => {
                      const { course, part, name } = label(s);
                      return (
                        <li key={s.id} className="relative flex items-center gap-2 py-1.5 pl-4 text-sm">
                          <span
                            className="absolute top-1/2 -left-[6px] h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-surface"
                            style={{ background: course ? tagFg(course.color) : "var(--muted)" }}
                            aria-hidden
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {course && <Icon value={course.icon} size={14} />}
                              <span className="truncate font-medium" title={part ? `${name} · ${part}` : name}>
                                {part ?? name}
                              </span>
                            </div>
                            <div className="truncate text-xs text-muted">
                              {part && `${name} · `}
                              {s.added ? t("added by hand") : t("ended at {time}", { time: clock(s.ended_at) })}
                              {s.efficiency != null && (
                                <>
                                  {" · "}
                                  <span style={{ color: efficiencyColor(s.efficiency) }}>
                                    {t("{n}% efficient", { n: s.efficiency })}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold tabular-nums">{formatMinutes(s.minutes)}</span>
                          <span className="flex shrink-0 items-center max-md:gap-1">
                            <button
                              className="icon-btn max-md:p-2"
                              onClick={() => setEditing(s.id)}
                              title={t("Edit")}
                              aria-label={t("Edit {label}", { label: `${part ?? name}, ${formatMinutes(s.minutes)}` })}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              className="icon-btn hover:text-danger max-md:p-2"
                              // Shows "Study time removed · Undo".
                              onClick={() => remove("sessions", s.id)}
                              title={t("Remove")}
                              aria-label={t("Remove {label}", {
                                label: `${part ?? name}, ${formatMinutes(s.minutes)}`,
                              })}
                            >
                              <Trash2 size={14} />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
            {days.length > shown && (
              <button className="btn mt-5 w-full justify-center" onClick={() => setShown((n) => n + PAGE)}>
                {t("Show earlier days")}
              </button>
            )}
          </>
        )}
      </Modal>
      {/* Next to the timeline, not in it: a click beside this window would close both. */}
      {edited && <EditTimeDialog key={edited.id} session={edited} onClose={() => setEditing(null)} />}
    </>
  );
}

function EditTimeDialog({ session: s, onClose }: { session: Session; onClose: () => void }) {
  const { update, profile } = useData();
  const { course, part, name } = useSessionLabel()(s);
  const today = todayISO();
  const [now] = useState(() => Date.now());
  const [minutes, setMinutes] = useState<number | null>(s.minutes);
  const [day, setDay] = useState(s.date);
  const [time, setTime] = useState(() => clock(s.ended_at));
  const [eff, setEff] = useState<number | null>(s.efficiency ?? null);
  const [target, setTarget] = useState<SessionLink | null>(() =>
    course
      ? {
          itemId: s.chapter_id ?? s.lesson_id ?? course.id,
          courseId: course.id,
          chapterId: s.chapter_id ?? null,
          lessonId: s.lesson_id ?? null,
          label: part ? `${name} · ${part}` : name,
        }
      : null,
  );
  // Only written when you pick something else, so time of a deleted course stays as it is.
  const [picked, setPicked] = useState(false);

  const moved = day !== s.date || (!s.added && time !== clock(s.ended_at));
  const end = new Date(`${day}T${s.added ? "12:00" : time}`);
  const badDay = !day || day > today;
  const badTime = !s.added && (!time || (moved && !badDay && end.getTime() > now));

  const save = () => {
    if (!minutes || badDay || badTime) return;
    const patch: Partial<Session> = {
      ...(minutes !== s.minutes && { minutes }),
      ...(moved && { date: day, ended_at: end.toISOString() }),
      ...(eff !== (s.efficiency ?? null) && { efficiency: eff }),
      ...(picked && {
        course_id: target?.courseId ?? null,
        chapter_id: target?.chapterId ?? null,
        lesson_id: target?.lessonId ?? null,
      }),
    };
    if (Object.keys(patch).length) {
      const before: Partial<Session> = {
        minutes: s.minutes,
        date: s.date,
        ended_at: s.ended_at,
        efficiency: s.efficiency ?? null,
        course_id: s.course_id,
        chapter_id: s.chapter_id ?? null,
        lesson_id: s.lesson_id ?? null,
      };
      update("sessions", s.id, patch);
      showToast(t("Study time changed"), {
        action: { label: t("Undo"), run: () => update("sessions", s.id, before) },
      });
    }
    onClose();
  };

  return (
    <Modal title={t("Edit study time")} onClose={onClose} width={440}>
      <div className="mb-4">
        <div className="mb-1 text-sm font-medium">{t("How long did you study?")}</div>
        <EstPicker value={minutes} onChange={setMinutes} choices={QUICK} clearLabel={t("Clear the time")} />
      </div>
      <div className="mb-4">
        <div className="mb-1 text-sm font-medium">{t("What did you study?")}</div>
        <TargetPicker
          day={badDay ? today : day}
          value={target}
          onChange={(v) => {
            setTarget(v);
            setPicked(true);
          }}
        />
      </div>
      <div className="mb-4 flex gap-3">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-sm font-medium">{t("Which day?")}</span>
          <input type="date" className="input" value={day} max={today} onChange={(e) => setDay(e.target.value)} />
        </label>
        {/* Time added by hand has no hour. */}
        {!s.added && (
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-sm font-medium">{t("Ended at")}</span>
            <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        )}
      </div>
      {(badDay || badTime) && (
        <p className="-mt-2 mb-4 text-xs font-medium text-danger" role="alert">
          {t("Pick a moment that isn't in the future.")}
        </p>
      )}
      {(profile?.session_efficiency !== false || s.efficiency != null) && (
        <div className="mb-5">
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-medium">{t("How efficient was it?")}</span>
            {eff != null ? (
              <span className="flex items-baseline gap-2">
                <span className="font-semibold tabular-nums" style={{ color: efficiencyColor(eff) }}>
                  {eff}% · {efficiencyWord(eff).label}
                </span>
                <button className="text-xs text-muted hover:text-text" onClick={() => setEff(null)}>
                  {t("Clear")}
                </button>
              </span>
            ) : (
              <span className="text-xs text-muted">{t("Drag to rate")}</span>
            )}
          </div>
          <input
            type="range"
            className={`eff-slider w-full ${eff == null ? "eff-unset" : ""}`}
            min={0}
            max={100}
            step={5}
            value={eff ?? 50}
            onChange={(e) => setEff(Number(e.target.value))}
            onClick={(e) => eff == null && setEff(Number((e.target as HTMLInputElement).value))}
            aria-label={t("Study efficiency in percent")}
          />
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button className="btn btn-primary disabled:opacity-40" onClick={save} disabled={!minutes || badDay || badTime}>
          {minutes ? t("Save {formatMinutes}", { formatMinutes: formatEst(minutes) }) : t("Save")}
        </button>
      </div>
    </Modal>
  );
}

/** Once for everyone who had an account before this: a popup that says the history is there. */
export function HistoryNews() {
  const { profile, setProfile } = useData();
  const { focusMode } = useTimer();
  const isPhone = useIsPhone();
  const router = useRouter();
  const path = usePathname();
  if (!profile || profile.history_seen || profile.onboarding_pending || focusMode) return null;
  const seen = () => setProfile({ history_seen: true });
  return (
    <Modal
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={18} className="shrink-0 text-accent" /> {t("New: your study history")}
        </span>
      }
      label={t("New: your study history")}
      onClose={seen}
      width={420}
    >
      <div className="mb-4 flex justify-center gap-2 rounded-xl bg-hover p-5" aria-hidden>
        <span className="btn pointer-events-none opacity-50 max-md:hidden">
          <ClockPlus size={14} /> {t("Add time")}
        </span>
        <span className="btn pointer-events-none ring-2 ring-accent">
          <History size={14} /> {t("History")}
        </span>
      </div>
      <p className="mb-5 text-sm text-muted">
        {/* My Day is under Plan on phones. */}
        {isPhone
          ? t(
              "Everything you studied is now in one timeline: tap the clock at the top of Plan. Forgot to stop the timer, or picked the wrong course? Edit it or remove it there.",
            )
          : t(
              "Everything you studied is now in one timeline in My Day. Forgot to stop the timer, or picked the wrong course? Edit it or remove it there.",
            )}
      </p>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={seen}>
          {t("Got it")}
        </button>
        <button
          className="btn btn-primary"
          onClick={() => {
            seen();
            if (path === "/day") window.dispatchEvent(new Event(OPEN_EVENT));
            else router.push("/day#history");
          }}
        >
          {t("Show me")}
        </button>
      </div>
    </Modal>
  );
}
