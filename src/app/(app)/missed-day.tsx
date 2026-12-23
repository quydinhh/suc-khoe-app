"use client";

import { useActionState } from "react";
import { OpButton, PLAN_ACTION_INITIAL, PlanStatus } from "@/components/plan-controls";
import { Card } from "@/components/ui";
import { planOp } from "@/lib/plan/form";
import { sessionInText, type Session } from "@/lib/plan/sessions";
import { planAction } from "./plan/actions";

/** Asks about yesterday's session while nobody said whether it happened. */
export function MissedDay({ day, session }: { day: string; session: Session }) {
  const [state, formAction, pending] = useActionState(planAction, PLAN_ACTION_INITIAL);
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Hôm qua có lịch {sessionInText(session)}. Bạn có tập không?</h2>
        <p className="text-sm text-muted">Không tập thì app dời buổi này sang ngày còn trống trong tuần.</p>
      </div>
      <PlanStatus state={state} />
      <form action={formAction}>
        <input type="hidden" name="day" value={day} />
        <fieldset disabled={pending} className="grid grid-cols-2 gap-2">
          <OpButton value={planOp.done(true)}>Có tập</OpButton>
          <OpButton value={planOp.flag("busy", true)}>Không tập</OpButton>
        </fieldset>
      </form>
    </Card>
  );
}
