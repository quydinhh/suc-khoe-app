"use client";

import { startTransition, useActionState } from "react";
import { Doubts } from "@/components/doubts";
import { Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import type { Weight } from "@/lib/body";
import { formatDayMonth } from "@/lib/dates";
import { withRetry } from "@/lib/lost-answer";
import { formatWeight } from "@/lib/profile-form";
import { saveWeightAction } from "./actions";

const save = withRetry(saveWeightAction);

/** Notes today's weight. */
export function WeightForm({ day, last }: { day: string; last: Weight | undefined }) {
  const [state, submit, pending] = useActionState(save, { errors: [], doubts: [], saved: null });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const entries = new FormData(form);
        startTransition(() => submit(entries));
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="day" value={day} />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Cân nặng hôm nay (kg)">
            <TextInput name="kg" inputMode="decimal" autoComplete="off" required placeholder={last ? `${formatWeight(last.kg)}, ${formatDayMonth(last.day)}` : ""} />
          </Field>
        </div>
        <PrimaryButton type="submit" disabled={pending} className="w-auto! shrink-0">
          {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : "Lưu cân"}
        </PrimaryButton>
      </div>
      {last ? null : <p className="text-xs text-muted">Nên cân buổi sáng, trước khi ăn.</p>}
      <Doubts messages={state.doubts} />
      <FormError messages={state.errors} />
      {state.saved && !pending ? (
        <p role="status" className="text-sm">
          {state.saved}
        </p>
      ) : null}
    </form>
  );
}
