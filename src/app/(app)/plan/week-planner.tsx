"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { OpButton, PlanToast, usePlanAction } from "@/components/plan-controls";
import { RowLink, Rows } from "@/components/rows";
import { SessionGlyph } from "@/components/session-badge";
import { ExtraSessions, SessionResultView } from "@/components/session-result";
import { Sheet, SheetRow } from "@/components/sheet";
import { Card } from "@/components/ui";
import { WEEKDAYS_SHORT } from "@/lib/dates";
import type { DaysOff } from "@/lib/plan/days-off";
import { planOp } from "@/lib/plan/form";
import { FREE_SESSIONS, isStrength, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import type { Cycle } from "@/lib/training/cycle";
import { EXERCISE_IDS } from "@/lib/training/exercises";
import { formatMinutes, guideFor, mainExercises } from "@/lib/training/guides";
import type { ExtraSession, SessionResult } from "@/lib/training/results";
import { DaysOffControls } from "./days-off-controls";
import { setDayOpen, useOpenDays } from "./open-days";

export type PlannerDay = {
  day: string;
  session: Session;
  football: boolean;
  coach: boolean;
  busy: boolean;
  /** The days off in a row from this one on, when it is one. */
  off: DaysOff | null;
  manual: boolean;
  done: boolean;
  isToday: boolean;
  /** Today or earlier: a session on it can be marked finished. */
  reached: boolean;
  /** What was lifted or run. */
  result: SessionResult | null;
  extras: ExtraSession[];
};

/** Pictures on an open day before the "+n" tile. */
const PREVIEW = 5;

const COACH_PRESETS: { label: string; weekdays: number[] }[] = [
  { label: "Không có", weekdays: [] },
  { label: "T2 · T4 · T6", weekdays: [0, 2, 4] },
  { label: "T3 · T5 · T7", weekdays: [1, 3, 5] },
];

type FormAction = (formData: FormData) => void;

export function WeekPlanner({
  monday,
  cycle,
  days,
  notes,
  editable,
  children,
}: {
  monday: string;
  cycle: Cycle;
  days: PlannerDay[];
  notes: string[];
  editable: boolean;
  /** More rows for the list at the end. */
  children: ReactNode;
}) {
  const [state, formAction, pending] = usePlanAction();
  const coachDays = days.flatMap((day, index) => (day.coach ? [index] : []));

  return (
    <>
      {notes.length > 0 ? (
        <Card>
          <h2 className="sr-only">Lưu ý tuần này</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <ul className="divide-y divide-border rounded-[22px] bg-surface px-4">
        {days.map((day, index) => (
          <li key={day.day}>
            <Day day={day} cycle={cycle} weekday={WEEKDAYS_SHORT[index]} editable={editable} pending={pending} formAction={formAction} />
          </li>
        ))}
      </ul>

      <Rows>
        {editable ? (
          <SheetRow once title="Ngày làm coach tuần này" sheet="Ngày làm coach" value={coachDays.length > 0 ? coachDays.map((index) => WEEKDAYS_SHORT[index]).join(", ") : "Không có"}>
            <form action={formAction}>
              <input type="hidden" name="monday" value={monday} />
              <fieldset disabled={pending} className="grid gap-2">
                {COACH_PRESETS.map((preset) => (
                  <OpButton key={preset.label} value={planOp.coachWeek(preset.weekdays)} pressed={preset.weekdays.join() === coachDays.join()}>
                    {preset.label}
                  </OpButton>
                ))}
              </fieldset>
            </form>
          </SheetRow>
        ) : null}
        {children}
        <RowLink href="/exercises" title="Giáo án và bài tập" value={`${EXERCISE_IDS.length} bài`} />
      </Rows>

      <PlanToast state={state} formAction={formAction} pending={pending} />
    </>
  );
}

function Day({ day, cycle, weekday, editable, pending, formAction }: { day: PlannerDay; cycle: Cycle; weekday: string; editable: boolean; pending: boolean; formAction: FormAction }) {
  const { minutes } = guideFor(day.session, cycle);
  const exercises = mainExercises(day.session, cycle);
  const open = useOpenDays()?.[day.day] ?? day.isToday;
  const details = `/workouts/${day.session}?day=${day.day}`;
  const tags = [
    day.busy ? "Báo nghỉ" : null,
    day.coach ? "Làm coach" : null,
    day.manual && !day.busy && !day.football ? "Tự chọn" : null,
    day.done ? "Đã tập" : null,
  ].filter((tag) => tag !== null);
  // Today's session is opened by the arrow and from Hôm nay.
  const recordable = day.reached && !day.busy && day.session !== "rest" && (!day.isToday || day.result !== null);

  return (
    <article id={`day-${day.day}`} className="relative scroll-mt-[calc(env(safe-area-inset-top)+1rem)]">
      <details
        className="group/day"
        open={open}
        onToggle={({ currentTarget }) => {
          if (currentTarget.open !== open) setDayOpen(day.day, currentTarget.open);
        }}
      >
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-2.5 pr-13 [&::-webkit-details-marker]:hidden">
          <span className="w-9 shrink-0 text-center">
            <span className="block text-xs text-muted">{weekday}</span>
            <span className="block text-2xl leading-6 display">{day.day.slice(8, 10)}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span data-session className={`font-semibold ${day.session === "rest" ? "text-muted" : ""}`}>
                {SESSION_LABEL[day.session]}
              </span>
              {day.isToday ? <span className="rounded-md bg-action px-1.5 text-xs font-semibold text-action-foreground">Hôm nay</span> : null}
              {tags.map((tag) => (
                <span key={tag} className="rounded-md bg-fill px-1.5 text-xs font-semibold">
                  {tag}
                </span>
              ))}
            </span>
            <span className="block text-sm text-muted">{minutes ? formatMinutes(minutes) : "Nghỉ hẳn hoặc đi bộ nhẹ"}</span>
          </span>
          <Chevron className="group-open/day:rotate-180" />
        </summary>

        <div className="flex flex-col gap-3 pb-4 empty:hidden">
          <ExtraSessions day={day.day} extras={day.extras} />
          {day.result ? (
            <SessionResultView result={day.result} />
          ) : exercises.length > 0 ? (
            <div className="grid grid-cols-6 gap-1.5">
              {exercises.slice(0, PREVIEW).map((id) => (
                <ExerciseThumb key={id} id={id} className="aspect-square w-full" />
              ))}
              {exercises.length > PREVIEW ? (
                <span className="flex aspect-square items-center justify-center rounded-xl bg-fill text-sm font-semibold text-muted">+{exercises.length - PREVIEW}</span>
              ) : null}
            </div>
          ) : null}
          {recordable ? (
            <Link href={details} className="flex min-h-12 items-center justify-center rounded-2xl bg-fill text-sm font-semibold text-accent">
              {recordLabel(day)}
            </Link>
          ) : null}
          {editable ? <DayControls day={day} pending={pending} formAction={formAction} /> : null}
        </div>
      </details>

      {/* Outside the summary, so tapping it never folds the day. */}
      <Link href={details} aria-label={`Xem chi tiết ${SESSION_LABEL[day.session]}`} className="absolute top-2.5 right-0 flex h-11 w-11 items-center justify-center rounded-[14px] bg-fill">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </Link>
    </article>
  );
}

function recordLabel({ session, result }: PlannerDay): string {
  if (result) return "Xem và sửa";
  if (isStrength(session)) return "Ghi số kí, số lần";
  return session === "football" ? "Gửi ảnh trận đấu" : "Gửi ảnh buổi chạy";
}

/** Everything that can be changed about a day. */
function DayControls({ day, pending, formAction }: { day: PlannerDay; pending: boolean; formAction: FormAction }) {
  const [swapping, setSwapping] = useState(false);
  const form = (children: ReactNode) => (
    <form action={formAction}>
      <input type="hidden" name="day" value={day.day} />
      <fieldset disabled={pending} className="flex flex-col gap-3">
        {children}
      </fieldset>
    </form>
  );

  if (day.off) {
    return form(
      <>
        <p className="text-sm text-muted">Buổi tập của ngày này đã được dời sang ngày khác nếu còn chỗ.</p>
        <DaysOffControls day={day.day} off={day.off} />
      </>,
    );
  }

  return (
    <>
      {form(
        <div className="grid grid-cols-2 gap-2">
          <OpButton value={planOp.flag("football", !day.football)} pressed={day.football}>
            Có trận đá banh
          </OpButton>
          <OpButton value={planOp.flag("coach", !day.coach)} pressed={day.coach}>
            Làm coach
          </OpButton>
          {day.football ? null : (
            <button type="button" aria-haspopup="dialog" onClick={() => setSwapping(true)} className="min-h-12 rounded-2xl bg-fill px-3 py-2 text-sm font-semibold transition-transform active:scale-[0.97]">
              Đổi buổi tập
            </button>
          )}
          <OpButton value={planOp.flag("busy", true)} tone="danger" className={day.football ? "col-span-2" : ""}>
            {day.isToday ? "Hôm nay tôi nghỉ" : "Báo nghỉ ngày này"}
          </OpButton>
          {day.reached && day.session !== "rest" ? (
            <OpButton value={planOp.done(!day.done)} pressed={day.done} className="col-span-2">
              {day.done ? "Đã tập xong" : "Đánh dấu đã tập xong"}
            </OpButton>
          ) : null}
        </div>,
      )}
      {day.football ? null : (
        <Sheet title="Đổi buổi tập" open={swapping} onClose={() => setSwapping(false)}>
          <div onSubmit={() => setSwapping(false)}>
            {form(
              <>
                {FREE_SESSIONS.map((session) => (
                  <OpButton key={session} value={planOp.session(session)} pressed={day.manual && day.session === session} className="flex items-center gap-3 text-base!">
                    <SessionGlyph session={session} className="h-5 w-5" />
                    {SESSION_LABEL[session]}
                  </OpButton>
                ))}
                {day.manual ? <OpButton value={planOp.session(null)}>Để app tự xếp</OpButton> : null}
                <p className="text-sm text-muted">Buổi bạn tự chọn, app không dời.</p>
              </>,
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
