"use client";

import Link from "next/link";
import { AdviceNote } from "@/components/advice-note";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { ExtraSessions, SessionResultView } from "@/components/session-result";
import { RunTargets } from "@/components/run-targets";
import { SessionIcon } from "@/components/session-badge";
import { Card, TextLink } from "@/components/ui";
import { OpButton, PlanToast, usePlanAction } from "@/components/plan-controls";
import type { DaysOff } from "@/lib/plan/days-off";
import { planOp } from "@/lib/plan/form";
import { isStrength, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import type { RunPlan } from "@/lib/training/conditioning";
import { EXERCISES, type ExerciseId } from "@/lib/training/exercises";
import type { Cycle } from "@/lib/training/cycle";
import { formatMinutes, formatTarget, guideFor, mainPrescriptions } from "@/lib/training/guides";
import { exerciseChoices } from "@/lib/training/next";
import { LOADS } from "@/lib/training/loads";
import { formatKg } from "@/lib/training/progression";
import type { Illness } from "@/lib/training/illness";
import type { Advice, Feeling } from "@/lib/training/readiness";
import type { ExtraSession, SessionResult, StrengthProgress } from "@/lib/training/results";
import { FeelingButtons } from "./feeling-buttons";
import { DaysOffControls } from "./days-off-controls";

export type TodayPlan = {
  day: string;
  session: Session;
  coach: boolean;
  busy: boolean;
  done: boolean;
  /** Tomorrow's session, when its week is already planned. */
  tomorrow: Session | null;
  off: DaysOff | null;
};

/** A lift with the weight to use today. */
export type TodayLift = { exercise: ExerciseId; kg: number | null; sets: number; amount: number };

/** Today's session with its guide and the two things done most often: calling the day off and marking it finished. */
export function TodayPlanCard({
  plan,
  cycle,
  advice,
  illness,
  feeling,
  lifts,
  run,
  result,
  progress,
  awaitsPhoto,
  extras,
}: {
  plan: TodayPlan;
  cycle: Cycle;
  advice: Advice | null;
  illness: Illness | null;
  feeling: Feeling | null;
  lifts: readonly TodayLift[];
  run: RunPlan | null;
  /** What has been recorded of the session so far. */
  result: SessionResult | null;
  /** How far that is, for a strength session. */
  progress: StrengthProgress | null;
  /** A match or run whose picture comes after it. */
  awaitsPhoto: boolean;
  extras: readonly ExtraSession[];
}) {
  const [state, formAction, pending] = usePlanAction();
  const guide = guideFor(plan.session, cycle);
  const items = plan.busy ? [] : mainPrescriptions(plan.session, cycle);
  const strength = isStrength(plan.session);
  const trains = plan.session !== "rest" && !plan.busy && !plan.done;
  const isIll = plan.busy && illness?.back === null;
  // Once something is recorded the session has begun, and leaving it out is no longer the question.
  const instead = trains && !result ? (advice?.instead ?? null) : null;
  const isOver = result !== null && !progress?.left;
  // A day that was trained on is no day off.
  const isTrained = plan.done && !plan.busy;
  const action = plan.session === "rest" ? "Gợi ý cho ngày nghỉ" : result ? "Xem và ghi tiếp" : strength ? "Mở buổi tập" : plan.session === "match_sim" ? "Mở bài chạy" : "Xem giáo án";

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Lịch hôm nay</h2>
        <TextLink href="/plan">Lịch tuần</TextLink>
      </div>

      <div className="flex items-center gap-3">
        <SessionIcon session={plan.busy ? "rest" : plan.session} size="lg" />
        <div>
          <p className="text-xl font-bold">{isIll ? "Nghỉ vì ốm" : plan.busy ? "Nghỉ (đã báo nghỉ)" : SESSION_LABEL[plan.session]}</p>
          <p className="text-sm text-muted">
            {isIll
              ? "Lịch tự dời cho tới khi bạn báo khỏe."
              : plan.busy
                ? "Buổi tập của hôm nay đã được dời sang ngày khác nếu tuần còn chỗ."
                : [guide.minutes ? formatMinutes(guide.minutes) : null, guide.effort].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      {advice ? <AdviceNote advice={advice} /> : null}
      {instead ? (
        <form action={formAction}>
          <input type="hidden" name="day" value={plan.day} />
          <fieldset disabled={pending}>
            <OpButton value={instead === "zone2" ? planOp.session("zone2") : planOp.flag("busy", true)} tone="primary" className="h-12 w-full">
              {instead === "zone2" ? "Đổi hôm nay sang Zone 2" : "Hôm nay tôi nghỉ"}
            </OpButton>
          </fieldset>
        </form>
      ) : null}
      {result?.kind === "lifts" && progress ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="font-semibold">{progress.left ? "Đang tập" : "Đã tập xong"}</span>
              <span className="text-muted">{progress.left ? ` · ${progress.planned - progress.left}/${progress.planned} bài` : ` · ${progress.lifts} bài, ${progress.sets} hiệp`}</span>
            </span>
            <Chevron className="group-open:rotate-180" />
          </summary>
          <div className="pt-2">
            <SessionResultView result={result} />
          </div>
        </details>
      ) : result ? (
        <SessionResultView result={result} />
      ) : null}
      {plan.busy ? null : (
        <Link
          href={`/workouts/${plan.session}?day=${plan.day}`}
          className={`flex h-12 items-center justify-center rounded-xl font-semibold ${instead || isOver ? "border border-border bg-background" : "bg-accent text-accent-foreground"}`}
        >
          {action}
        </Link>
      )}
      {trains && !result ? (
        <FeelingButtons feeling={feeling}>
          <form action={formAction} className="contents">
            <input type="hidden" name="day" value={plan.day} />
            <fieldset disabled={pending} className="contents">
              <OpButton value={planOp.ill(true)} className="px-1!">
                Tôi bị ốm
              </OpButton>
            </fieldset>
          </form>
        </FeelingButtons>
      ) : null}

      <ExtraSessions day={plan.day} extras={extras} />
      {result ? null : items.length > 0 ? (
        <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1" aria-label="Bài tập trong buổi">
          {items.map((item) => {
            // The lift may have been swapped for one of its alternatives last time.
            const lift = lifts.find(({ exercise }) => exerciseChoices(item).includes(exercise));
            const exercise = lift?.exercise ?? item.exercise;
            return (
              <li key={item.exercise} className="relative flex w-20 shrink-0 flex-col gap-1 text-center text-xs">
                <ExerciseThumb id={exercise} className="h-20 w-20" />
                <span className="sr-only">{EXERCISES[exercise].name}</span>
                {lift?.kg ? <span className="text-sm font-semibold">{formatKg(lift.kg, LOADS[exercise])}</span> : null}
                <span className="text-muted">{lift ? `${lift.sets} × ${lift.amount}` : formatTarget(item.target)}</span>
              </li>
            );
          })}
        </ul>
      ) : run && !plan.busy ? (
        <RunTargets plan={run} />
      ) : null}

      {plan.coach || awaitsPhoto || (plan.tomorrow && !isIll) ? (
        <div className="text-sm text-muted">
          {awaitsPhoto ? <p>Tập xong thì gửi ảnh ở nút “Thêm ảnh”.</p> : null}
          {plan.coach ? <p>Hôm nay có buổi làm coach.</p> : null}
          {plan.tomorrow && !isIll ? <p>Ngày mai: {SESSION_LABEL[plan.tomorrow]}.</p> : null}
        </div>
      ) : null}

      <PlanToast state={state} formAction={formAction} pending={pending} />

      {isTrained && result && !plan.off ? null : (
        <form action={formAction}>
          <input type="hidden" name="day" value={plan.day} />
          <fieldset disabled={pending} className="grid grid-cols-2 gap-2">
            {isIll ? (
              <OpButton value={planOp.ill(false)} tone={illness.days > 1 ? "primary" : "neutral"} className="col-span-2">
                {illness.days > 1 ? "Tôi khỏe rồi" : "Tôi không ốm"}
              </OpButton>
            ) : plan.off ? (
              <div className="col-span-2 flex flex-col gap-3">
                <DaysOffControls day={plan.day} off={plan.off} />
              </div>
            ) : (
              <>
                {plan.session === "rest" ? (
                  <OpButton value={planOp.train()}>Tôi muốn tập</OpButton>
                ) : (
                  <OpButton value={planOp.done(!plan.done)} pressed={plan.done} className={isTrained ? "col-span-2" : ""}>
                    {plan.done ? "Đã tập xong" : "Đã tập xong?"}
                  </OpButton>
                )}
                {instead === "rest" || isTrained ? null : (
                  <OpButton value={planOp.flag("busy", true)} tone="danger">
                    Hôm nay tôi nghỉ
                  </OpButton>
                )}
                {plan.session === "rest" ? (
                  <OpButton value={planOp.ill(true)} className="col-span-2">
                    Tôi bị ốm
                  </OpButton>
                ) : null}
              </>
            )}
          </fieldset>
        </form>
      )}
    </Card>
  );
}
