"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui";
import { OpButton, PLAN_ACTION_INITIAL, PlanStatus } from "@/components/plan-controls";
import { planOp } from "@/lib/plan/form";
import { FREE_SESSIONS, SESSION_DETAIL, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import { planAction } from "./actions";

export type PlannerDay = {
  day: string;
  session: Session;
  football: boolean;
  coach: boolean;
  busy: boolean;
  manual: boolean;
  done: boolean;
  isToday: boolean;
  /** Today or earlier: a session on it can be marked finished. */
  reached: boolean;
};

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

const COACH_PRESETS: { label: string; weekdays: number[] }[] = [
  { label: "T2 · T4 · T6", weekdays: [0, 2, 4] },
  { label: "T3 · T5 · T7", weekdays: [1, 3, 5] },
  { label: "Không có", weekdays: [] },
];

export function WeekPlanner({
  monday,
  days,
  notes,
  editable,
}: {
  monday: string;
  days: PlannerDay[];
  notes: string[];
  editable: boolean;
}) {
  const [state, formAction, pending] = useActionState(planAction, PLAN_ACTION_INITIAL);
  const coachDays = days.flatMap((day, index) => (day.coach ? [index] : []));

  return (
    <>
      <PlanStatus state={state} />

      {editable ? (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">Ngày làm coach tuần này</h2>
            <p className="text-sm text-muted">Chọn nhanh ở đây, hoặc bật tắt từng ngày bên dưới.</p>
          </div>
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

      <ul className="flex flex-col gap-2">
        {days.map((day, index) => (
          <li key={day.day}>
            <DayCard
              day={day}
              weekday={WEEKDAY_SHORT[index]}
              editable={editable}
              pending={pending}
              formAction={formAction}
            />
          </li>
        ))}
      </ul>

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
    </>
  );
}

function DayCard({
  day,
  weekday,
  editable,
  pending,
  formAction,
}: {
  day: PlannerDay;
  weekday: string;
  editable: boolean;
  pending: boolean;
  formAction: (formData: FormData) => void;
}) {
  const tags = [
    day.isToday ? "Hôm nay" : null,
    day.busy ? "Báo nghỉ" : null,
    day.coach ? "Làm coach" : null,
    day.manual && !day.busy ? "Tự chọn" : null,
    day.done ? "Đã tập" : null,
  ].filter((tag) => tag !== null);

  return (
    <details
      id={`day-${day.day}`}
      className={`rounded-2xl border bg-surface ${day.isToday ? "border-accent" : "border-border"}`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="flex w-10 flex-col items-center leading-tight">
          <span className="text-xs text-muted">{weekday}</span>
          <span className="text-lg font-semibold">{day.day.slice(8, 10)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block font-semibold ${day.session === "rest" ? "text-muted" : ""}`}>
            {SESSION_LABEL[day.session]}
          </span>
          {tags.length > 0 ? <span className="block text-xs text-muted">{tags.join(" · ")}</span> : null}
        </span>
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>

      <div className="flex flex-col gap-4 border-t border-border p-4">
        <p className="text-sm text-muted">{SESSION_DETAIL[day.session]}</p>
        {editable ? (
          <form action={formAction}>
            <input type="hidden" name="day" value={day.day} />
            <fieldset disabled={pending} className="flex flex-col gap-4">
              <DayControls day={day} />
            </fieldset>
          </form>
        ) : null}
      </div>
    </details>
  );
}

function DayControls({ day }: { day: PlannerDay }) {
  if (day.busy) {
    return (
      <>
        <p className="text-sm">Bạn đã báo nghỉ ngày này, buổi tập của nó đã được dời sang ngày khác nếu còn chỗ.</p>
        <OpButton value={planOp.flag("busy", false)}>Bỏ báo nghỉ</OpButton>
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
            <p className="text-xs text-muted">Bạn đã tự chọn buổi này nên app sẽ không dời nó.</p>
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
