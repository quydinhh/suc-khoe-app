"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AdviceNote } from "@/components/advice-note";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { ExtraSessions, SessionResultView } from "@/components/session-result";
import { RunSummary } from "@/components/run-profile";
import { RunTargets } from "@/components/run-targets";
import { Rows, Row } from "@/components/rows";
import { Stage } from "@/components/stage";
import { buttonClass, Card } from "@/components/ui";
import { OpButton, PlanToast, usePlanAction } from "@/components/plan-controls";
import type { DaysOff } from "@/lib/plan/days-off";
import { planOp } from "@/lib/plan/form";
import { isStrength, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import type { RunPlan, Simulation } from "@/lib/training/conditioning";
import { EXERCISES, type ExerciseId } from "@/lib/training/exercises";
import type { Cycle } from "@/lib/training/cycle";
import { formatMinutes, formatTarget, guideFor, mainPrescriptions, type Block } from "@/lib/training/guides";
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

/** Labels too long for the largest type. */
const LONG_NAME = 12;

/**
 * Today's session: on the dark top of the screen what it is, how hard to go and the button that starts it, and under
 * it the lifts or speeds and the ways to change the day. `top` comes before all that, `asked` right after the dark part.
 */
export function TodayPlanCard({
  plan,
  cycle,
  advice,
  illness,
  feeling,
  lifts,
  run,
  simulation,
  result,
  progress,
  awaitsPhoto,
  awaitsNumbers,
  extras,
  top,
  asked,
}: {
  plan: TodayPlan;
  cycle: Cycle;
  advice: Advice | null;
  illness: Illness | null;
  feeling: Feeling | null;
  lifts: readonly TodayLift[];
  /** An easy run. */
  run: RunPlan | null;
  /** The treadmill run in place of a match. */
  simulation: Simulation | null;
  /** What has been recorded of the session so far. */
  result: SessionResult | null;
  /** How far that is, for a strength session. */
  progress: StrengthProgress | null;
  /** A match or run whose picture comes after it. */
  awaitsPhoto: boolean;
  /** This morning's numbers are still missing: getting them in comes first. */
  awaitsNumbers: boolean;
  extras: readonly ExtraSession[];
  top: ReactNode;
  asked: ReactNode;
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
  const name = isIll ? "Nghỉ vì ốm" : plan.busy ? "Nghỉ" : SESSION_LABEL[plan.session];
  const isLong = name.length > LONG_NAME;
  // For a strength session the advice already says when to stop.
  const effort = strength && advice ? null : guide.effort;
  const length = plan.busy ? (isIll ? null : "Đã báo nghỉ") : [guide.minutes ? formatMinutes(guide.minutes) : null, effort].filter(Boolean).join(", ");

  return (
    <>
      <Stage>
        {top}

        <div className="relative mt-3.5 flex flex-wrap items-baseline gap-x-3">
          <h2 className={`uppercase display ${isLong ? "text-[min(2.7rem,10.4vw)] leading-12.5 whitespace-nowrap" : "text-[3.5rem] leading-14.5"}`}>
            <span className="sr-only">Lịch hôm nay: </span>
            {name}
          </h2>
          {length ? <p className="text-sm text-muted">{length}</p> : null}
        </div>
        {plan.busy ? (
          <p className="text-foreground/85">{isIll ? "Lịch tự dời cho tới khi bạn báo khỏe." : "Buổi tập của hôm nay đã được dời sang ngày khác nếu tuần còn chỗ."}</p>
        ) : null}

        <div className="mt-1 flex flex-col gap-3">
          {advice ? <AdviceNote advice={advice} /> : null}
          {instead ? (
            <form action={formAction}>
              <input type="hidden" name="day" value={plan.day} />
              <fieldset disabled={pending}>
                <OpButton value={instead === "zone2" ? planOp.session("zone2") : planOp.flag("busy", true)} tone="primary">
                  {instead === "zone2" ? "Đổi hôm nay sang Zone 2" : "Hôm nay tôi nghỉ"}
                </OpButton>
              </fieldset>
            </form>
          ) : null}
          {plan.busy ? null : (
            <Link href={`/workouts/${plan.session}?day=${plan.day}&back=today`} className={buttonClass(instead || isOver || awaitsNumbers || plan.session === "rest" ? "quiet" : "main")}>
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
        </div>
      </Stage>

      {asked}

      {result?.kind === "lifts" && progress ? (
        <Card className="py-1!">
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="font-semibold">{progress.left ? "Đang tập" : "Đã tập xong"}</span>
                <span className="text-muted">{progress.left ? ` · ${progress.planned - progress.left}/${progress.planned} bài` : ` · ${progress.lifts} bài, ${progress.sets} hiệp`}</span>
              </span>
              <Chevron className="group-open:rotate-180" />
            </summary>
            <div className="pt-2 pb-3">
              <SessionResultView result={result} />
            </div>
          </details>
        </Card>
      ) : result ? (
        <Card>
          <SessionResultView result={result} />
        </Card>
      ) : items.length > 0 ? (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4" aria-label="Bài tập trong buổi">
          {items.map((item) => {
            // The lift may have been swapped for one of its alternatives last time.
            const lift = lifts.find(({ exercise }) => exerciseChoices(item).includes(exercise));
            const exercise = lift?.exercise ?? item.exercise;
            const target = lift ? `${lift.sets} × ${lift.amount}` : formatTarget(item.target);
            return (
              <li key={item.exercise} className="relative w-29.5 shrink-0 overflow-hidden rounded-[18px] bg-stage pb-2.5 text-sm on-stage dark:ring-1 dark:ring-white/8 dark:ring-inset">
                <ExerciseThumb id={exercise} className="h-24 w-full rounded-none!" />
                <span className="sr-only">{EXERCISES[exercise].name}</span>
                <span className="block px-3 pt-1.5 text-[1.75rem] leading-7.5 display">{lift?.kg ? <Kilos text={formatKg(lift.kg, LOADS[exercise])} /> : target}</span>
                {lift?.kg ? <span className="block px-3 text-muted">{target}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : simulation && !plan.busy ? (
        <Card className="flex flex-col gap-3.5">
          <RunSummary simulation={simulation} />
        </Card>
      ) : run && !plan.busy ? (
        <Card className="py-1!">
          <RunTargets plan={run} />
        </Card>
      ) : !plan.busy && (plan.session === "football" || plan.session === "rest") ? (
        <Outline blocks={guide.blocks} />
      ) : null}

      <ExtraSessions day={plan.day} extras={extras} />

      <PlanToast state={state} formAction={formAction} pending={pending} />

      {isTrained && result && !plan.off ? null : (
        <form action={formAction}>
          <input type="hidden" name="day" value={plan.day} />
          <fieldset disabled={pending} className="grid grid-cols-2 gap-2">
            {isIll ? (
              <OpButton value={planOp.ill(false)} tone={illness.days > 1 ? "primary" : "neutral"} className={`col-span-2 ${illness.days > 1 ? "" : "bg-surface!"}`}>
                {illness.days > 1 ? "Tôi khỏe rồi" : "Tôi không ốm"}
              </OpButton>
            ) : plan.off ? (
              <Card className="col-span-2 flex flex-col gap-3">
                <DaysOffControls day={plan.day} off={plan.off} />
              </Card>
            ) : (
              <>
                {plan.session === "rest" ? (
                  <OpButton value={planOp.train()} className="bg-surface!">
                    Tôi muốn tập
                  </OpButton>
                ) : (
                  <OpButton value={planOp.done(!plan.done)} pressed={plan.done} className={isTrained ? "col-span-2" : "bg-surface!"}>
                    {plan.done ? "Đã tập xong" : "Đã tập xong?"}
                  </OpButton>
                )}
                {instead === "rest" || isTrained ? null : plan.session === "rest" ? (
                  <OpButton value={planOp.ill(true)} className="bg-surface!">
                    Tôi bị ốm
                  </OpButton>
                ) : null}
                {instead === "rest" || isTrained ? null : (
                  <OpButton value={planOp.flag("busy", true)} tone="danger" className={`bg-surface! ${plan.session === "rest" ? "col-span-2" : ""}`}>
                    Hôm nay tôi nghỉ
                  </OpButton>
                )}
              </>
            )}
          </fieldset>
        </form>
      )}

      {plan.coach || awaitsPhoto || (plan.tomorrow && !isIll) ? (
        <Rows>
          {awaitsPhoto ? <Row title="Tập xong thì gửi ảnh ở nút “Thêm ảnh”." /> : null}
          {plan.coach ? <Row title="Hôm nay có buổi làm coach." /> : null}
          {plan.tomorrow && !isIll ? <Row title="Ngày mai" value={SESSION_LABEL[plan.tomorrow]} /> : null}
        </Rows>
      ) : null}
    </>
  );
}

/** "82,5 kg" with the unit in small type. */
function Kilos({ text }: { text: string }) {
  const space = text.indexOf(" ");
  if (space === -1) return text;
  return (
    <>
      {text.slice(0, space)}
      <span className="ml-0.5 font-sans text-xs font-semibold text-muted">{text.slice(space)}</span>
    </>
  );
}

/** What a session without weights or speeds is made of. */
function Outline({ blocks }: { blocks: readonly Block[] }) {
  const [first] = blocks;
  const rows = blocks.every(({ meta }) => meta) ? blocks.map(({ title, meta }) => ({ name: title, dose: meta })) : first.kind === "steps" ? first.steps : [];
  return (
    <Rows>
      {rows.map(({ name, dose }) => (
        <Row key={name} title={name} value={dose} />
      ))}
    </Rows>
  );
}
