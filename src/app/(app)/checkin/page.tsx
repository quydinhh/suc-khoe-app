import type { Metadata } from "next";
import { Suspense } from "react";
import { getCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { CheckinForm, type CheckinDefaults } from "./checkin-form";

export const metadata: Metadata = { title: "Nhập số liệu" };

export default function CheckinPage({ searchParams }: PageProps<"/checkin">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Nhập số liệu</h1>
      <p className="-mt-3 text-sm text-muted">Đọc các số trong Huawei Health rồi điền vào. Ô nào không có thì để trống.</p>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <CheckinContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CheckinContent({ searchParams }: Pick<PageProps<"/checkin">, "searchParams">) {
  await requireOwner();
  const maxDay = today();
  const requested = (await searchParams).day;
  const day = typeof requested === "string" && isIsoDay(requested) && requested <= maxDay ? requested : maxDay;
  const existing = await getCheckin(day);

  const text = (value: number | null | undefined) => (value == null ? "" : String(value));
  const defaults: CheckinDefaults = {
    day,
    sleepHours: existing?.sleepMinutes == null ? "" : String(Math.floor(existing.sleepMinutes / 60)),
    sleepMins: existing?.sleepMinutes == null ? "" : String(existing.sleepMinutes % 60),
    sleepScore: text(existing?.sleepScore),
    restingHr: text(existing?.restingHr),
    hrvMs: text(existing?.hrvMs),
    energy: text(existing?.energy),
    soreness: text(existing?.soreness),
    note: existing?.note ?? "",
  };

  // The inputs are uncontrolled, and Next keeps visited routes mounted (Activity),
  // so remount whenever the day or its saved data changes. Otherwise a revisit
  // would show the stale form instead of what is in the database.
  const version = existing ? existing.updatedAt.getTime() : "new";
  return <CheckinForm key={`${day}:${version}`} defaults={defaults} maxDay={maxDay} />;
}
