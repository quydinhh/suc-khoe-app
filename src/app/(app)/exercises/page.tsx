import type { Metadata } from "next";
import { Suspense } from "react";
import { ExerciseRow } from "@/components/exercise";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { requireOwner } from "@/lib/dal";
import { EXERCISE_GROUP_LABEL, EXERCISE_GROUPS, EXERCISE_IDS, EXERCISES } from "@/lib/training/exercises";

export const metadata: Metadata = { title: "Thư viện bài tập" };

export default function ExercisesPage() {
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/plan", label: "Lịch tuần" }} />
        <StageTitle>Thư viện bài tập</StageTitle>
      </Stage>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  await requireOwner();
  return (
    <>
      {EXERCISE_GROUPS.map((group) => (
        <Card key={group}>
          <h2 className="font-semibold">{EXERCISE_GROUP_LABEL[group]}</h2>
          <ul className="mt-1 divide-y divide-border">
            {EXERCISE_IDS.filter((id) => EXERCISES[id].group === group).map((id) => (
              <li key={id}>
                <ExerciseRow id={id} />
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}
