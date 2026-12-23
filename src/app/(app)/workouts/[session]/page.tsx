import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdviceNote } from "@/components/advice-note";
import { SessionIcon, TONE_CLASS } from "@/components/session-badge";
import { isCardioSession } from "@/lib/activity-form";
import { getCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayShortVi, formatDayVi, isIsoDay } from "@/lib/dates";
import { isFreeSession, isSession, isStrength, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import { isEditableDay, listPlanDays } from "@/lib/plan/week";
import { getCycle, listActivities, listLogsBefore, listLogsOn } from "@/lib/training-log";
import { CYCLE_WEEKS, type Cycle } from "@/lib/training/cycle";
import { formatMinutes, guideFor } from "@/lib/training/guides";
import { loggableExercises } from "@/lib/training/logger-options";
import { morningState, trainingAdvice, type Advice } from "@/lib/training/readiness";
import { today } from "@/lib/today";
import { ActivitySection } from "./activity-result";
import { GuideBlock, type Logging } from "./guide-block";
import { SetEntries } from "./set-logger";
import { TrainEarly } from "./train-early";

export const metadata: Metadata = { title: "Buổi tập" };

type Props = PageProps<"/workouts/[session]">;

export default function WorkoutPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <Workout params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function loadLogging(session: Logging["session"], day: string, now: string, level: Logging["level"], cycle: Cycle): Promise<Logging> {
  const [history, logged] = await Promise.all([listLogsBefore(day, loggableExercises(session)), listLogsOn(day)]);
  return { session, day, history, logged, level, cycle, live: day === now };
}

async function adviceFor(session: Session, day: string): Promise<Advice | null> {
  const [checkin, days] = await Promise.all([getCheckin(day), listPlanDays(addDays(day, -2), addDays(day, -1))]);
  return trainingAdvice(session, morningState(day, checkin, days));
}

/** What the plan has put on the day this session was brought forward from. */
async function movedNote(session: Session, from: string): Promise<string | null> {
  const [row] = await listPlanDays(from, from);
  if (!row) return null;
  const label = formatDayShortVi(from);
  return row.session === session
    ? `Đã xếp lại lịch. ${label} vẫn là ${SESSION_LABEL[session]} để tuần đó đủ buổi.`
    : `Đã xếp lại lịch. ${label} giờ là ${row.session === "rest" ? "ngày nghỉ" : SESSION_LABEL[row.session]}.`;
}

const dayParam = (value: string | string[] | undefined) => (typeof value === "string" && isIsoDay(value) ? value : null);

async function Workout({ params, searchParams }: Props) {
  await requireOwner();
  const { session } = await params;
  if (!isSession(session)) notFound();

  const now = today();
  const query = await searchParams;
  const day = dayParam(query.day);
  const from = dayParam(query.from);
  const moved = day === now && from !== null ? await movedNote(session, from) : null;
  const cycle = await getCycle(day ?? now, now);
  const advice = day === now ? await adviceFor(session, now) : null;
  const logging = day !== null && day <= now && isStrength(session) ? await loadLogging(session, day, now, advice?.level ?? null, cycle) : null;
  const workouts = isCardioSession(session) ? await listActivities(day !== null && day < now ? day : now) : [];
  const guide = guideFor(session, cycle, advice?.level ?? null);
  const tone = TONE_CLASS[guide.tone];
  // The lifts or the run plan are what the page is for. Everything around them starts folded.
  const hasPlan = isStrength(session) || session === "match_sim";

  return (
    <>
      <Link href="/plan" className="text-sm font-medium text-accent">
        Lịch tuần
      </Link>

      <header className={`-mt-1 flex items-center gap-3 rounded-2xl border p-4 ${tone.border} ${tone.tint}`}>
        <SessionIcon session={session} size="lg" />
        <div>
          {day ? (
            <p className="text-sm text-muted">
              {formatDayVi(day)}
              {session === "rest" || session === "football" || day < cycle.anchor ? null : ` · ${cycle.light ? "Tuần nhẹ" : `Tuần ${cycle.week}/${CYCLE_WEEKS}`}`}
            </p>
          ) : null}
          <h1 className="text-2xl font-bold">{SESSION_LABEL[session]}</h1>
          {guide.minutes ? (
            <p className="text-sm">
              {formatMinutes(guide.minutes)}, {guide.effort}
            </p>
          ) : null}
        </div>
      </header>

      {moved ? (
        <p role="status" className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
          {moved}
        </p>
      ) : null}

      {day !== null && day > now && isEditableDay(day, now) && isFreeSession(session) && session !== "rest" ? <TrainEarly session={session} from={day} /> : null}

      {advice ? <AdviceNote advice={advice} /> : null}

      {isCardioSession(session) ? <ActivitySection day={day} session={session} workouts={workouts} today={now} level={advice?.level ?? null} cycle={cycle} /> : null}

      {day === null && session !== "rest" ? (
        <Link href={`/workouts/${session}?day=${now}`} className="flex h-12 items-center justify-center rounded-xl border border-border bg-surface font-semibold text-accent">
          Ghi buổi này cho hôm nay
        </Link>
      ) : null}

      <SetEntries key={`${session}:${day}`}>
        {guide.blocks.map((block, index) => (
          <GuideBlock key={block.title} block={block} tone={guide.tone} logging={logging} open={index === 0 && !hasPlan} />
        ))}
      </SetEntries>
    </>
  );
}
