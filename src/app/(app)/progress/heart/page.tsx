import type { Metadata } from "next";
import { Suspense } from "react";
import { Row, Rows } from "@/components/rows";
import { requireOwner } from "@/lib/dal";
import { getHeart } from "@/lib/profile";
import { today } from "@/lib/today";
import { listActivities } from "@/lib/training-log";
import { planFromMatch } from "@/lib/training/conditioning";
import { MeasureDetail, UsualNote, UsualScale } from "../detail";
import { loadMornings } from "../mornings";
import { DetailSkeleton } from "../parts";

export const metadata: Metadata = { title: "Nhịp tim" };

type Props = PageProps<"/progress/heart">;

export default function HeartPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <HeartRate searchParams={searchParams} />
    </Suspense>
  );
}

async function HeartRate({ searchParams }: Pick<Props, "searchParams">) {
  await requireOwner();
  const day = today();
  const [mornings, activities, heart] = await Promise.all([loadMornings(day), listActivities(day), getHeart(day)]);
  const { back } = await searchParams;
  const resting = mornings.of("heart");
  const zones = planFromMatch(activities, heart);
  return (
    <MeasureDetail name="heart" mornings={mornings} back={back} side={<UsualNote {...resting} />} under={<UsualScale {...resting} />}>
      {zones ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 pt-2 font-semibold">{zones.title}</h2>
          <Rows>
            {zones.targets.map(({ label, value }) => (
              <Row key={label} title={label} value={value} />
            ))}
          </Rows>
          <p className="px-1 text-sm text-muted">{zones.text}</p>
        </section>
      ) : null}
    </MeasureDetail>
  );
}
