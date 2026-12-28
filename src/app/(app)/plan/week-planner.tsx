"use client";

import Link from "next/link";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { ExtraSessions, SessionResultView } from "@/components/session-result";
import { SessionIcon } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { OpButton, PlanToast, usePlanAction } from "@/components/plan-controls";
import { WEEKDAYS_SHORT } from "@/lib/dates";
import type { DaysOff } from "@/lib/plan/days-off";
import { planOp } from "@/lib/plan/form";
import { FREE_SESSIONS, isStrength, SESSION_LABEL, SESSIONS, type Session } from "@/lib/plan/sessions";
import type { Cycle } from "@/lib/training/cycle";
import { EXERCISE_IDS } from "@/lib/training/exercises";
import { formatMinutes, guideFor, mainExercises } from "@/lib/training/guides";
import type { ExtraSession, SessionResult } from "@/lib/training/results";
import { DaysOffControls } from "./days-off-controls";
import { setDayOpen, useOpenDays } from "./open-days";
import { WeekOverview } from "./week-overview";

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


/** Pictures on a day card before the "+n" tile. */
const PREVIEW = 4;

const COACH_PRESETS: { label: string; weekdays: number[] }[] = [
  { label: "T2 · T4 · T6", weekdays: [0, 2, 4] },
  { label: "T3 · T5 · T7", weekdays: [1, 3, 5] },
  { label: "Không có", weekdays: [] },
];

export function WeekPlanner({
  monday,
  cycle,
  days,
  notes,
  editable,
}: {
  monday: string;
  cycle: Cycle;
  days: PlannerDay[];
  notes: string[];
  editable: boolean;
}) {
  const [state, formAction, pending] = usePlanAction();
  const coachDays = days.flatMap((day, index) => (day.coach ? [index] : []));

  return (
    <>
      <WeekOverview days={days} weekdays={WEEKDAYS_SHORT} cycle={cycle} />

      {notes.length > 0 ? (
        <Card className="flex flex-col gap-2">
          <h2 className="font-semibold">Lưu ý tuần này</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <ul className="flex flex-col gap-3">
        {days.map((day, index) => (
          <li key={day.day}>
            <DayCard
              day={day}
              cycle={cycle}
              weekday={WEEKDAYS_SHORT[index]}
              editable={editable}
              pending={pending}
              formAction={formAction}
            />
          </li>
        ))}
      </ul>

      {editable ? (
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">Ngày làm coach tuần này</h2>
          <form action={formAction}>
            <input type="hidden" name="monday" value={monday} />
            <fieldset disabled={pending} className="grid grid-cols-3 gap-2">
              {COACH_PRESETS.map((preset) => (
                <OpButton
                  key={preset.label}
                  value={planOp.coachWeek(preset.weekdays)}
                  pressed={preset.weekdays.join() === coachDays.join()}
                >
                  {preset.label}
                </OpButton>
              ))}
            </fieldset>
          </form>
        </Card>
      ) : null}

      <TrainingLibrary />

      <PlanToast state={state} formAction={formAction} pending={pending} />
    </>
  );
}

function DayCard({
  day,
  cycle,
  weekday,
  editable,
  pending,
  formAction,
}: {
  day: PlannerDay;
  cycle: Cycle;
  weekday: string;
  editable: boolean;
  pending: boolean;
  formAction: (formData: FormData) => void;
}) {
  const guide = guideFor(day.session, cycle);
  const exercises = mainExercises(day.session, cycle);
  const open = useOpenDays()?.[day.day] ?? day.isToday;
  const details = `/workouts/${day.session}?day=${day.day}`;
  const tags = [
    day.isToday ? "Hôm nay" : null,
    day.busy ? "Báo nghỉ" : null,
    day.coach ? "Làm coach" : null,
    day.manual && !day.busy && !day.football ? "Tự chọn" : null,
    day.done ? "Đã tập" : null,
  ].filter((tag) => tag !== null);

  return (
    <article
      id={`day-${day.day}`}
      className={`relative scroll-mt-[calc(env(safe-area-inset-top)+1rem)] rounded-[22px] bg-surface ${day.isToday ? "ring-2 ring-accent ring-inset" : ""}`}
    >
      <details
        className="group/day"
        open={open}
        onToggle={({ currentTarget }) => {
          if (currentTarget.open !== open) setDayOpen(day.day, currentTarget.open);
        }}
      >
        <summary className="flex cursor-pointer list-none flex-col gap-3 p-4 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-3 pr-13">
            <span className="flex w-9 flex-col items-center leading-tight">
              <span className="text-xs text-muted">{weekday}</span>
              <span className="text-lg font-semibold">{day.day.slice(8, 10)}</span>
            </span>
            <SessionIcon session={day.session} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1">
                <span data-session className={`font-semibold ${day.session === "rest" ? "text-muted" : ""}`}>
                  {SESSION_LABEL[day.session]}
                </span>
                <Chevron className="group-open/day:rotate-180" />
              </span>
              <span className="block text-sm text-muted">
                {guide.minutes ? formatMinutes(guide.minutes) : "Nghỉ hẳn hoặc đi bộ nhẹ"}
              </span>
            </span>
          </span>

          {tags.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    tag === "Hôm nay" || tag === "Đã tập" ? "bg-accent/10 text-accent" : "bg-muted/10 text-muted"
                  }`}
                >
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </summary>

        <div className="flex flex-col gap-3 px-4 pb-4 empty:hidden">
          <ExtraSessions day={day.day} extras={day.extras} />
          {day.result ? (
            <SessionResultView result={day.result} />
          ) : exercises.length > 0 ? (
            <div className="grid grid-cols-5 gap-2">
              {exercises.slice(0, PREVIEW).map((id) => (
                <ExerciseThumb key={id} id={id} className="aspect-square w-full" />
              ))}
              <span className="flex aspect-square items-center justify-center rounded-2xl bg-fill text-sm font-medium text-muted">
                +{exercises.length - PREVIEW}
              </span>
            </div>
          ) : null}

          {day.reached && !day.busy && day.session !== "rest" ? (
            <Link
              href={details}
              className="flex h-11 items-center justify-center rounded-2xl bg-fill text-sm font-semibold text-accent"
            >
              {recordLabel(day)}
            </Link>
          ) : null}
        </div>

        {editable ? (
          <details className="group border-t border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
              Đổi lịch
              <Chevron className="group-open:rotate-180" />
            </summary>
            <form action={formAction} className="px-4 pt-1 pb-4">
              <input type="hidden" name="day" value={day.day} />
              <fieldset disabled={pending} className="flex flex-col gap-4">
                <DayControls day={day} />
              </fieldset>
            </form>
          </details>
        ) : null}
      </details>

      {/* Outside the summary, so tapping it never folds the card. */}
      <Link
        href={details}
        aria-label={`Xem chi tiết ${SESSION_LABEL[day.session]}`}
        className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-[14px] bg-fill"
      >
        <Chevron className="-rotate-90" />
      </Link>
    </article>
  );
}

function recordLabel({ session, result }: PlannerDay): string {
  if (result) return "Xem và sửa";
  if (isStrength(session)) return "Ghi số kí, số lần";
  return session === "football" ? "Gửi ảnh trận đấu" : "Gửi ảnh buổi chạy";
}

/** Every session guide, whether or not this week has it, and the exercise library. */
function TrainingLibrary() {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">Giáo án và bài tập</h2>
      <ul className="grid grid-cols-2 gap-2">
        {SESSIONS.filter((session) => session !== "rest").map((session) => (
          <li key={session}>
            <Link href={`/workouts/${session}`} className="flex h-full items-center gap-2.5 rounded-2xl bg-fill p-2.5 text-sm font-medium">
              <SessionIcon session={session} />
              {SESSION_LABEL[session]}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/exercises" className="flex h-full items-center gap-2.5 rounded-2xl bg-fill p-2.5 text-sm font-medium">
            <ExerciseThumb id="back-squat" className="h-10 w-10" />
            {EXERCISE_IDS.length} bài tập
          </Link>
        </li>
      </ul>
    </Card>
  );
}

function DayControls({ day }: { day: PlannerDay }) {
  if (day.off) {
    return (
      <>
        <p className="text-sm">Bạn đã báo nghỉ ngày này, buổi tập của nó đã được dời sang ngày khác nếu còn chỗ.</p>
        <DaysOffControls day={day.day} off={day.off} />
      </>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <OpButton value={planOp.flag("football", !day.football)} pressed={day.football}>
          Có trận đá banh
        </OpButton>
        <OpButton value={planOp.flag("coach", !day.coach)} pressed={day.coach}>
          Làm coach
        </OpButton>
      </div>

      {day.football ? null : (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Đổi buổi tập của ngày này</p>
          <div className="grid grid-cols-2 gap-2">
            {FREE_SESSIONS.map((session) => (
              <OpButton key={session} value={planOp.session(session)} pressed={day.manual && day.session === session}>
                {SESSION_LABEL[session]}
              </OpButton>
            ))}
            {day.manual ? <OpButton value={planOp.session(null)}>Để app tự xếp</OpButton> : null}
          </div>
          {day.manual ? (
            <p className="text-xs text-muted">Buổi bạn tự chọn, app không dời.</p>
          ) : null}
        </div>
      )}

      {day.reached && day.session !== "rest" ? (
        <OpButton value={planOp.done(!day.done)} pressed={day.done}>
          {day.done ? "Đã tập xong" : "Đánh dấu đã tập xong"}
        </OpButton>
      ) : null}

      <OpButton value={planOp.flag("busy", true)} tone="danger">
        {day.isToday ? "Hôm nay tôi nghỉ" : "Báo nghỉ ngày này"}
      </OpButton>
    </>
  );
}
