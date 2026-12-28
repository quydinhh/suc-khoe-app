import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExerciseLink } from "@/components/exercise";
import { RowLink, Rows } from "@/components/rows";
import { SessionIcon } from "@/components/session-badge";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { requireOwner } from "@/lib/dal";
import { SESSION_LABEL, SESSIONS } from "@/lib/plan/sessions";
import { EXERCISE_GROUP_LABEL, EXERCISE_GROUPS, EXERCISE_IDS, EXERCISES } from "@/lib/training/exercises";
import { formatMinutes, GUIDES } from "@/lib/training/guides";

export const metadata: Metadata = { title: "Giáo án và bài tập" };

const TRAINED = SESSIONS.filter((session) => session !== "rest");

export default function ExercisesPage() {
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/plan", label: "Lịch tuần" }} />
        <StageTitle>Giáo án và bài tập</StageTitle>
        <p className="mt-1 text-sm text-muted">
          {TRAINED.length} giáo án, {EXERCISE_IDS.length} bài
        </p>
        <nav aria-label="Tới nhóm cơ" className="relative -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
          {EXERCISE_GROUPS.map((group) => (
            <Link key={group} href={`#${group}`} replace className="flex min-h-11 shrink-0 items-center rounded-2xl bg-fill px-3.5 text-sm font-semibold active:opacity-70">
              {EXERCISE_GROUP_LABEL[group]}
            </Link>
          ))}
        </nav>
      </Stage>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-[22px] bg-surface" />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  await requireOwner();
  return (
    <>
      <Rows>
        {TRAINED.map((session) => {
          const { minutes } = GUIDES[session];
          return (
            <RowLink
              key={session}
              href={`/workouts/${session}`}
              icon={<SessionIcon session={session} />}
              title={<span className="font-medium">{SESSION_LABEL[session]}</span>}
              note={minutes ? formatMinutes(minutes) : undefined}
            />
          );
        })}
      </Rows>
      {EXERCISE_GROUPS.map((group) => (
        <section key={group} id={group} aria-labelledby={`${group}-title`} className="scroll-mt-(--stage-top)">
          <h2 id={`${group}-title`} className="px-1 pt-2 pb-2.5 font-semibold">
            {EXERCISE_GROUP_LABEL[group]}
          </h2>
          <Card className="py-1!">
            <ul className="divide-y divide-border">
              {EXERCISE_IDS.filter((id) => EXERCISES[id].group === group).map((id) => (
                <li key={id}>
                  <ExerciseLink id={id} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </>
  );
}
