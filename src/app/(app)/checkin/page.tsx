import type { Metadata } from "next";
import { Suspense } from "react";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { checkinFormValues } from "@/lib/checkin-form";
import { getCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { CheckinEditor } from "./checkin-form";

export const metadata: Metadata = { title: "Nhập số liệu" };

export default function CheckinPage({ searchParams }: PageProps<"/checkin">) {
  return (
    <Suspense
      fallback={
        <Stage opened>
          <StageBar back={{ href: "/", label: "Hôm nay" }} />
          <StageTitle>Nhập số liệu</StageTitle>
        </Stage>
      }
    >
      <CheckinContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckinContent({ searchParams }: Pick<PageProps<"/checkin">, "searchParams">) {
  await requireOwner();
  const maxDay = today();
  const requested = (await searchParams).day;
  const picked = typeof requested === "string" && isIsoDay(requested) && requested <= maxDay ? requested : null;
  const day = picked ?? maxDay;
  const saved = await getCheckin(day);

  return <CheckinEditor saved={checkinFormValues(day, saved)} version={saved ? String(saved.updatedAt.getTime()) : "new"} isToday={picked === null} maxDay={maxDay} />;
}
