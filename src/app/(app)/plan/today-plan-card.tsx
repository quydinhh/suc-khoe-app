"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card } from "@/components/ui";
import { OpButton, PLAN_ACTION_INITIAL, PlanStatus } from "@/components/plan-controls";
import { planOp } from "@/lib/plan/form";
import { SESSION_DETAIL, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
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

/** Today's session with the two things done most often: calling the day off and marking it finished. */
export function TodayPlanCard({ plan }: { plan: TodayPlan }) {
  const [state, formAction, pending] = useActionState(planAction, PLAN_ACTION_INITIAL);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Lịch hôm nay</h2>
        <Link href="/plan" className="text-sm font-medium text-accent">
          Lịch tuần
        </Link>
      </div>

      <div>
        <p className="text-xl font-bold">{plan.busy ? "Nghỉ (đã báo nghỉ)" : SESSION_LABEL[plan.session]}</p>
        <p className="text-sm text-muted">
          {plan.busy ? "Buổi tập của hôm nay đã được dời sang ngày khác nếu tuần còn chỗ." : SESSION_DETAIL[plan.session]}
        </p>
        {plan.coach ? <p className="mt-1 text-sm text-muted">Hôm nay có buổi làm coach.</p> : null}
        {plan.tomorrow ? <p className="mt-1 text-sm text-muted">Ngày mai: {SESSION_LABEL[plan.tomorrow]}.</p> : null}
      </div>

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
