import type { Metadata } from "next";
import { Suspense } from "react";
import { checkinFormValues } from "@/lib/checkin-form";
import { getCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { CheckinEditor } from "./checkin-form";

export const metadata: Metadata = { title: "Nhập số liệu" };

export default function CheckinPage({ searchParams }: PageProps<"/checkin">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Nhập số liệu</h1>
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
  const saved = await getCheckin(day);

  return (
    <CheckinEditor saved={checkinFormValues(day, saved)} version={saved ? String(saved.updatedAt.getTime()) : "new"} maxDay={maxDay} />
  );
}
