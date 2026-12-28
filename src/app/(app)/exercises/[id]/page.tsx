import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cues, ExerciseFigure, ExerciseLink, MuscleChips } from "@/components/exercise";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { requireOwner } from "@/lib/dal";
import { isSession, SESSION_LABEL } from "@/lib/plan/sessions";
import { EXERCISES, isExercise } from "@/lib/training/exercises";
import { alternativesTo } from "@/lib/training/guides";

type Props = PageProps<"/exercises/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: isExercise(id) ? EXERCISES[id].name : "Không có trang này" };
}

export default function ExercisePage(props: Props) {
  return (
    <Suspense fallback={<Stage className="min-h-96">{null}</Stage>}>
      <Exercise {...props} />
    </Suspense>
  );
}

async function Exercise({ params, searchParams }: Props) {
  await requireOwner();
  const [{ id }, { session, ...rest }] = await Promise.all([params, searchParams]);
  if (!isExercise(id)) notFound();
  const { name, summary } = EXERCISES[id];
  const others = alternativesTo(id);
  const kept = Object.entries(rest).filter((entry): entry is [string, string] => typeof entry[1] === "string");
  const guide = isSession(session) ? { href: `/workouts/${session}?${new URLSearchParams(kept)}`, label: SESSION_LABEL[session] } : null;
  const from = guide ? `?${new URLSearchParams([["session", String(session)], ...kept])}` : "";

  return (
    <>
      <Stage opened>
        <StageBar back={guide ?? { href: "/exercises", label: "Giáo án" }} />
        <ExerciseFigure id={id} className="h-59 short:h-44" />
        <StageTitle className="relative">{name}</StageTitle>
        <p className="mt-1 mb-3.5 text-sm text-muted">{summary}</p>
        <MuscleChips id={id} />
      </Stage>
      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold">Kỹ thuật</h2>
        <Cues id={id} />
      </Card>
      {others.length > 0 ? (
        <Card className="pb-1!">
          <h2 className="font-semibold">Bài thay thế</h2>
          <ul className="divide-y divide-border">
            {others.map(({ exercise, when }) => (
              <li key={exercise}>
                <ExerciseLink id={exercise} note={when} from={from} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
