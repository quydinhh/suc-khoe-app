import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { getCycleReview } from "@/lib/cycle-data";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";
import { getCycle } from "@/lib/training-log";
import { cycleNumbered, lastBuilt } from "@/lib/training/cycle";
import { CycleResult, Dates } from "../cycle-review";

export const metadata: Metadata = { title: "Tổng kết chu kỳ" };

type Props = { searchParams: Promise<{ n?: string | string[] }> };

export default function CyclePage(props: Props) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-[22px] bg-surface" />}>
      <Review {...props} />
    </Suspense>
  );
}

async function Review({ searchParams }: Props) {
  await requireOwner();
  const { n } = await searchParams;
  const day = today();
  const cycle = await getCycle(day, day);
  const number = Number(n);
  if (!Number.isInteger(number) || number < 1 || number > (lastBuilt(cycle)?.number ?? 0)) notFound();
  const review = await getCycleReview(cycleNumbered(number, cycle));
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/progress/training", label: "Tập luyện" }} />
        <StageTitle>Tổng kết chu kỳ {number}</StageTitle>
        <p className="mt-1 text-sm text-muted">
          <Dates review={review} />
        </p>
      </Stage>
      <Card>
        <CycleResult review={review} />
      </Card>
    </>
  );
}
