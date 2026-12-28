import type { Metadata } from "next";
import { Suspense } from "react";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";
import { MeasureDetail, UsualNote, UsualScale } from "../detail";
import { loadMornings } from "../mornings";
import { DetailSkeleton } from "../parts";

export const metadata: Metadata = { title: "HRV" };

type Props = PageProps<"/progress/hrv">;

export default function HrvPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Hrv searchParams={searchParams} />
    </Suspense>
  );
}

async function Hrv({ searchParams }: Pick<Props, "searchParams">) {
  await requireOwner();
  const mornings = await loadMornings(today());
  const { back } = await searchParams;
  const hrv = mornings.of("hrv");
  return <MeasureDetail name="hrv" mornings={mornings} back={back} side={<UsualNote {...hrv} />} under={<UsualScale {...hrv} />} />;
}
