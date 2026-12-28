import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RowLink, Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { getCycleReview } from "@/lib/cycle-data";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";
import { getCycle } from "@/lib/training-log";
import { cycleNumbered, lastBuilt } from "@/lib/training/cycle";
import { CycleFocus, cycleHref, CycleNumbers, Dates, LiftList, liftLists } from "../cycle-review";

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
  const { sessions, focus } = review;
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/progress/training", label: "Tập luyện" }} />
        <StageTitle>Tổng kết chu kỳ {number}</StageTitle>
        <p className="mt-1 text-sm text-muted">
          <Dates review={review} />
        </p>
        {sessions.planned > 0 ? (
          <>
            <p className="mt-3 flex items-baseline gap-2">
              <strong className="text-[5rem] leading-[4.75rem] text-accent display">{sessions.done}</strong>
              <span className="text-lg text-muted">/{sessions.planned} buổi</span>
            </p>
            <div aria-hidden="true" className="mt-2.5 flex gap-1">
              {Array.from({ length: sessions.planned }, (_, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full ${i < sessions.done ? "bg-accent" : "bg-border"}`} />
              ))}
            </div>
          </>
        ) : null}
        {focus ? (
          <div className="mt-4">
            <CycleFocus text={focus} />
          </div>
        ) : null}
      </Stage>
      {review.topSpeed || review.matchPace || review.sleep ? (
        <Card>
          <CycleNumbers review={review} />
        </Card>
      ) : null}
      {liftLists(review).map(({ title, lifts }) => (
        <section key={title}>
          <h2 className="px-1 pt-2 pb-2.5 font-semibold">{title}</h2>
          <Card className="py-1!">
            <LiftList lifts={lifts} />
          </Card>
        </section>
      ))}
      {number > 1 ? (
        <Rows>
          <RowLink href={cycleHref(number - 1)} title={`Xem chu kỳ ${number - 1}`} />
        </Rows>
      ) : null}
    </>
  );
}
