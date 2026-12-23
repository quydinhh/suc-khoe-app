"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AdviceNote } from "@/components/advice-note";
import { ExerciseThumb } from "@/components/exercise";
import { SessionIcon } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { OpButton, PLAN_ACTION_INITIAL, PlanStatus } from "@/components/plan-controls";
import { planOp } from "@/lib/plan/form";
import { SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import { formatMinutes, GUIDES, mainExercises } from "@/lib/training/guides";
import type { Advice } from "@/lib/training/readiness";
import { planAction } from "./actions";

export type TodayPlan = {
  day: string;
  session: Session;
  coach: boolean;
  busy: boolean;
  done: boolean;
  /** Tomorrow's session, when its week is already planned. */
  tomorrow: Session | null;
};

/** Today's session with its guide and the two things done most often: calling the day off and marking it finished. */
export function TodayPlanCard({ plan, advice }: { plan: TodayPlan; advice: Advice | null }) {
  const [state, formAction, pending] = useActionState(planAction, PLAN_ACTION_INITIAL);
  const guide = GUIDES[plan.session];
  const exercises = plan.busy ? [] : mainExercises(plan.session);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Lịch hôm nay</h2>
        <Link href="/plan" className="text-sm font-medium text-accent">
          Lịch tuần
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <SessionIcon session={plan.busy ? "rest" : plan.session} size="lg" />
        <div>
          <p className="text-xl font-bold">{plan.busy ? "Nghỉ (đã báo nghỉ)" : SESSION_LABEL[plan.session]}</p>
          <p className="text-sm text-muted">
            {plan.busy
              ? "Buổi tập của hôm nay đã được dời sang ngày khác nếu tuần còn chỗ."
              : [guide.minutes ? formatMinutes(guide.minutes) : null, guide.effort].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      {advice ? <AdviceNote advice={advice} /> : null}

      {exercises.length > 0 ? (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Bài tập trong buổi">
          {exercises.map((id) => (
            <li key={id}>
              <ExerciseThumb id={id} className="h-20 w-20" />
            </li>
          ))}
        </ul>
      ) : null}

      {plan.busy ? null : (
        <Link
          href={`/workouts/${plan.session}?day=${plan.day}`}
          className="flex h-12 items-center justify-center rounded-xl bg-accent font-semibold text-accent-foreground"
        >
          {plan.session === "rest" ? "Gợi ý cho ngày nghỉ" : "Xem giáo án"}
        </Link>
      )}

      {plan.coach || plan.tomorrow ? (
        <div className="text-sm text-muted">
          {plan.coach ? <p>Hôm nay có buổi làm coach.</p> : null}
          {plan.tomorrow ? <p>Ngày mai: {SESSION_LABEL[plan.tomorrow]}.</p> : null}
        </div>
      ) : null}

      <PlanStatus state={state} />

      <form action={formAction}>
        <input type="hidden" name="day" value={plan.day} />
        <fieldset disabled={pending} className="grid grid-cols-2 gap-2">
          {plan.busy ? (
            <OpButton value={planOp.flag("busy", false)} className="col-span-2">
              Bỏ báo nghỉ
            </OpButton>
          ) : (
            <>
              {advice?.offerEasy ? (
                <OpButton value={planOp.session("zone2")} className="col-span-2">
                  Đổi hôm nay sang Zone 2
                </OpButton>
              ) : null}
              {plan.session === "rest" ? null : (
                <OpButton value={planOp.done(!plan.done)} pressed={plan.done}>
                  {plan.done ? "Đã tập xong" : "Đã tập xong?"}
                </OpButton>
              )}
              <OpButton
                value={planOp.flag("busy", true)}
                tone="danger"
                className={plan.session === "rest" ? "col-span-2" : ""}
              >
                Hôm nay tôi nghỉ
              </OpButton>
            </>
          )}
        </fieldset>
      </form>
    </Card>
  );
}
