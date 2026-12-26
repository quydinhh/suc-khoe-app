import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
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
      <header>
        <h1 className="text-2xl font-bold">Tổng kết chu kỳ {number}</h1>
        <Dates review={review} />
      </header>
      <Card className="pb-1!">
        <CycleResult review={review} />
      </Card>
    </>
  );
}
