import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdviceNote } from "@/components/advice-note";
import { ArtCredit } from "@/components/exercise";
import { SessionIcon, TONE_CLASS } from "@/components/session-badge";
import { isCardioSession } from "@/lib/activity-form";
import { getCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { formatDayVi, isIsoDay } from "@/lib/dates";
import { isSession, isStrength, SESSION_LABEL } from "@/lib/plan/sessions";
import { listActivities, listLogsBefore, listLogsOn } from "@/lib/training-log";
import { GUIDES, formatMinutes } from "@/lib/training/guides";
import { loggableExercises } from "@/lib/training/logger-options";
import { trainingAdvice } from "@/lib/training/readiness";
import { today } from "@/lib/today";
import { ActivitySection } from "./activity-result";
import { GuideBlock, type Logging } from "./guide-block";
import { SetEntries } from "./set-logger";

export const metadata: Metadata = { title: "Buổi tập" };

type Props = PageProps<"/workouts/[session]">;

export default function WorkoutPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <Workout params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function loadLogging(session: Logging["session"], day: string, now: string, level: Logging["level"]): Promise<Logging> {
  const [history, logged] = await Promise.all([listLogsBefore(day, loggableExercises(session)), listLogsOn(day)]);
  return { session, day, history, logged, level, live: day === now };
}

async function Workout({ params, searchParams }: Props) {
  await requireOwner();
  const { session } = await params;
  if (!isSession(session)) notFound();

  const now = today();
  const requested = (await searchParams).day;
  const day = typeof requested === "string" && isIsoDay(requested) ? requested : null;
  const checkin = day === now ? await getCheckin(day) : undefined;
  const advice = checkin ? trainingAdvice(session, checkin) : null;
  const logging = day !== null && day <= now && isStrength(session) ? await loadLogging(session, day, now, advice?.level ?? null) : null;
  const workouts = isCardioSession(session) ? await listActivities(day !== null && day < now ? day : now) : [];
  const guide = GUIDES[session];
  const tone = TONE_CLASS[guide.tone];

  const facts = [
    { label: "Thời lượng", value: guide.minutes ? formatMinutes(guide.minutes) : "Cả ngày" },
    { label: "Cường độ", value: guide.effort },
  ];

  return (
    <>
      <Link href="/plan" className="text-sm font-medium text-accent">
        Lịch tuần
      </Link>

      <header className={`-mt-1 flex flex-col gap-4 rounded-2xl border p-4 ${tone.border} ${tone.tint}`}>
        <div className="flex items-center gap-3">
          <SessionIcon session={session} size="lg" />
          <div>
            {day ? <p className="text-sm text-muted">{formatDayVi(day)}</p> : null}
            <h1 className="text-2xl font-bold">{SESSION_LABEL[session]}</h1>
          </div>
        </div>
        <p className="text-sm">{guide.goal}</p>
        <dl className="grid grid-cols-2 gap-3">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-xs text-muted">{fact.label}</dt>
              <dd className="font-semibold">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <ul className="flex flex-wrap gap-1.5" aria-label="Trọng tâm">
          {guide.focus.map((focus) => (
            <li key={focus} className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.border} ${tone.text}`}>
              {focus}
            </li>
          ))}
        </ul>
      </header>

      {advice ? <AdviceNote advice={advice} /> : null}

      {isCardioSession(session) ? <ActivitySection day={day} session={session} workouts={workouts} today={now} level={advice?.level ?? null} /> : null}

      {day === null && session !== "rest" ? (
        <Link href={`/workouts/${session}?day=${now}`} className="flex h-12 items-center justify-center rounded-xl border border-border bg-surface font-semibold text-accent">
          Ghi buổi này cho hôm nay
        </Link>
      ) : null}

      <SetEntries key={`${session}:${day}`}>
        {guide.blocks.map((block) => (
          <GuideBlock key={block.title} block={block} tone={guide.tone} logging={logging} />
        ))}
      </SetEntries>

      {guide.sources ? (
        <section className="flex flex-col gap-1 text-xs text-muted">
          <h2 className="font-semibold">Cơ sở của gợi ý</h2>
          {guide.sources.map((source) => (
            <p key={source.url}>
              {source.text}{" "}
              <a href={source.url} target="_blank" rel="noreferrer" className="underline">
                Xem nguồn
              </a>
            </p>
          ))}
        </section>
      ) : null}

      <ArtCredit />
    </>
  );
}
