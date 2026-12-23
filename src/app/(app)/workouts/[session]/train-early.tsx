"use client";

import { useActionState } from "react";
import { trainEarly } from "@/app/(app)/plan/actions";
import { FormError, PrimaryButton } from "@/components/ui";
import { isCardioSession } from "@/lib/activity-form";
import type { Session } from "@/lib/plan/sessions";

/** On a later day's session: do it today and let the plan move around it. */
export function TrainEarly({ session, from }: { session: Session; from: string }) {
  const [state, action, pending] = useActionState(trainEarly, { error: null });
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="session" value={session} />
      <input type="hidden" name="from" value={from} />
      <FormError messages={state.error ? [state.error] : []} />
      <PrimaryButton disabled={pending}>{isCardioSession(session) ? "Chạy luôn hôm nay" : "Tập luôn hôm nay"}</PrimaryButton>
      <p className="text-center text-sm text-muted">Lịch tuần tự xếp lại.</p>
    </form>
  );
}
