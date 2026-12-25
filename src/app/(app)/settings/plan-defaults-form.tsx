"use client";

import { useActionState } from "react";
import { FormError, PrimaryButton } from "@/components/ui";
import { withRetry } from "@/lib/lost-answer";
import type { PlanDefaults } from "@/lib/plan/form";
import { COACH_DAY_MODES, COACH_DAY_MODE_LABEL } from "@/lib/plan/sessions";
import { savePlanDefaults } from "../plan/actions";

const save = withRetry(savePlanDefaults);
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function PlanDefaultsForm({ defaults }: { defaults: PlanDefaults }) {
  const [state, formAction, pending] = useActionState(save, { saved: false, errors: [] });

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <WeekdayPicker name="football" legend="Ngày thường có trận đá banh" checked={defaults.defaultFootballDays} />
      <WeekdayPicker name="coach" legend="Ngày thường làm coach" checked={defaults.defaultCoachDays} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Vào ngày làm coach</legend>
        {COACH_DAY_MODES.map((mode) => (
          <label key={mode} className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-background px-3 text-sm has-checked:border-accent">
            <input type="radio" name="coachDayMode" value={mode} defaultChecked={defaults.coachDayMode === mode} className="h-4 w-4 accent-accent" />
            {COACH_DAY_MODE_LABEL[mode]}
          </label>
        ))}
      </fieldset>

      <p className="text-xs text-muted">
        Lịch từ hôm nay sẽ được xếp lại. Ngày bạn đã tự đổi vẫn giữ.
      </p>

      <FormError messages={state.errors} />
      {state.saved && !pending ? (
        <p role="status" className="text-sm font-medium text-accent">
          Đã lưu.
        </p>
      ) : null}
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu lịch mặc định"}
      </PrimaryButton>
    </form>
  );
}

function WeekdayPicker({ name, legend, checked }: { name: string; legend: string; checked: readonly number[] }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((label, index) => (
          <label key={label} className="relative">
            <input type="checkbox" name={name} value={index} defaultChecked={checked.includes(index)} className="peer sr-only" />
            <span className="flex h-11 items-center justify-center rounded-xl border border-border bg-background text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
