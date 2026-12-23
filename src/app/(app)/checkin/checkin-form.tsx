"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import { saveCheckin } from "./actions";

export type CheckinDefaults = {
  day: string;
  sleepHours: string;
  sleepMins: string;
  sleepScore: string;
  restingHr: string;
  hrvMs: string;
  energy: string;
  soreness: string;
  note: string;
};

const RATINGS = ["1", "2", "3", "4", "5"];

export function CheckinForm({ defaults, maxDay }: { defaults: CheckinDefaults; maxDay: string }) {
  const [state, formAction, pending] = useActionState(saveCheckin, { errors: [] });
  const router = useRouter();

  // Picking another day loads that day's saved values instead of silently
  // carrying this day's numbers over to it.
  function loadDay(value: string) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && value <= maxDay && value !== defaults.day) {
      router.replace(`/checkin?day=${value}`);
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Ngày">
        <TextInput
          type="date"
          name="day"
          defaultValue={defaults.day}
          max={maxDay}
          required
          onChange={(event) => loadDay(event.target.value)}
        />
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Thời gian ngủ đêm qua</legend>
        <div className="grid grid-cols-2 gap-3">
          <TextInput type="number" name="sleepHours" inputMode="numeric" min={0} max={24} placeholder="Giờ" aria-label="Số giờ ngủ" defaultValue={defaults.sleepHours} />
          <TextInput type="number" name="sleepMins" inputMode="numeric" min={0} max={59} placeholder="Phút" aria-label="Số phút ngủ" defaultValue={defaults.sleepMins} />
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Điểm giấc ngủ" hint="0–100">
          <TextInput type="number" name="sleepScore" inputMode="numeric" min={0} max={100} defaultValue={defaults.sleepScore} />
        </Field>
        <Field label="Nhịp tim nghỉ" hint="bpm">
          <TextInput type="number" name="restingHr" inputMode="numeric" min={25} max={150} defaultValue={defaults.restingHr} />
        </Field>
      </div>

      <Field label="HRV" hint="ms, để trống nếu đồng hồ không hiển thị">
        <TextInput type="number" name="hrvMs" inputMode="numeric" min={1} max={300} defaultValue={defaults.hrvMs} />
      </Field>

      <Rating name="energy" legend="Năng lượng khi thức dậy" low="Kiệt sức" high="Rất khỏe" defaultValue={defaults.energy} />
      <Rating name="soreness" legend="Độ mỏi cơ" low="Không mỏi" high="Rất mỏi" defaultValue={defaults.soreness} />

      <Field label="Ghi chú">
        <textarea
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={defaults.note}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
      </Field>

      <FormError messages={state.errors} />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu"}
      </PrimaryButton>
    </form>
  );
}

function Rating({
  name,
  legend,
  low,
  high,
  defaultValue,
}: {
  name: string;
  legend: string;
  low: string;
  high: string;
  defaultValue: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-5 gap-2">
        {RATINGS.map((value) => (
          <label key={value} className="relative">
            <input type="radio" name={name} value={value} defaultChecked={defaultValue === value} className="peer sr-only" />
            <span className="flex h-12 items-center justify-center rounded-xl border border-border bg-background font-semibold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {value}
            </span>
          </label>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted">
        <span>1 · {low}</span>
        <span>5 · {high}</span>
      </div>
    </fieldset>
  );
}
