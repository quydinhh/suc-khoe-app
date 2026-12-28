import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdviceNote } from "@/components/advice-note";
import { SessionIcon, TONE_CLASS } from "@/components/session-badge";
import { TextLink } from "@/components/ui";
import { isCardioSession } from "@/lib/activity-form";
import { listCheckinsSince } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayShortVi, formatDayVi, isIsoDay } from "@/lib/dates";
import { isFreeSession, isSession, isStrength, SESSION_LABEL, type Session } from "@/lib/plan/sessions";
import { isEditableDay, listPlanDays } from "@/lib/plan/week";
import { getHeart } from "@/lib/profile";
import { getCycle, HISTORY_DAYS, lastLiftBefore, listActivities, listLogsBefore, listLogsOn, listLogsSince } from "@/lib/training-log";
import { isHardTomorrow, isStrained, unrecovered } from "@/lib/training/coach";
import type { Heart, Workout as Activity } from "@/lib/training/conditioning";
import { CYCLE_WEEKS, type Cycle } from "@/lib/training/cycle";
import { formatMinutes, guideFor } from "@/lib/training/guides";
import { loggableExercises } from "@/lib/training/logger-options";
import { morningState, tiredDays, trainingAdvice, type Advice } from "@/lib/training/readiness";
import { isUnusual, usualBefore } from "@/lib/training/usual";
import { isStillOn, now as clock, today } from "@/lib/today";
import { ActivitySection } from "./activity-result";
import { GuideBlock, type Logging } from "./guide-block";
import { SetEntries } from "./set-logger";
import { TrainEarly } from "./train-early";
import { WorkoutFlow } from "./workout-flow";

export const metadata: Metadata = { title: "Buổi tập" };

type Props = PageProps<"/workouts/[session]">;

export default function WorkoutPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <Workout params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function loadLogging(session: Logging["session"], day: string, live: boolean, level: Logging["level"], cycle: Cycle): Promise<Logging> {
  const [history, logged, checkins, lastLift] = await Promise.all([
    listLogsBefore(day, loggableExercises(session)),
    listLogsOn(day),
    listCheckinsSince(addDays(day, -HISTORY_DAYS)),
    lastLiftBefore(day),
  ]);
  return { session, day, history, logged, level, cycle, tired: tiredDays(checkins), lastLift, live };
}

async function adviceFor(session: Session, day: string, workouts: readonly Activity[], heart: Heart, light: boolean): Promise<Advice | null> {
  const [from, yesterday, tomorrow] = [addDays(day, -2), addDays(day, -1), addDays(day, 1)];
  const [checkins, days, logs] = await Promise.all([listCheckinsSince(addDays(day, -HISTORY_DAYS)), listPlanDays(from, tomorrow), listLogsSince(from, yesterday)]);
  const checkin = checkins.find((row) => row.day === day);
  const current = clock();
  const time = day === current.day ? current.time : "23:59";
  return trainingAdvice(
    session,
    morningState(day, checkins, {
      strained: isStrained(day, days, logs, workouts, heart),
      heavyLegs: unrecovered(workouts, heart, day, time, session) !== null,
      hardTomorrow: isHardTomorrow(day, days),
      unusual: isUnusual(checkin, usualBefore(day, checkins)),
    }),
    light,
  );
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
  const until = day !== null && day < now ? day : now;
  // A session trained past midnight goes on as it began.
  const live = day !== null && isStillOn(day);
  const [workouts, heart] = await Promise.all([isCardioSession(session) || live ? listActivities(until) : [], getHeart(until)]);
  const advice = live ? await adviceFor(session, day, workouts, heart, cycle.light) : null;
  const logging = day !== null && day <= now && isStrength(session) ? await loadLogging(session, day, live, advice?.level ?? null, cycle) : null;
  const guide = guideFor(session, cycle, advice?.level ?? null);
  const tone = TONE_CLASS[guide.tone];
  // The lifts or the run plan are what the page is for. Everything around them starts folded.
  const hasPlan = isStrength(session) || session === "match_sim";

  return (
    <>
      <div className="flex">
        <TextLink href="/plan">Lịch tuần</TextLink>
      </div>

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

      {isCardioSession(session) ? <ActivitySection day={day} session={session} workouts={workouts} heart={heart} today={now} level={advice?.level ?? null} cycle={cycle} /> : null}

      {day === null && session !== "rest" ? (
        <Link href={`/workouts/${session}?day=${now}`} className="flex h-12 items-center justify-center rounded-xl border border-border bg-surface font-semibold text-accent">
          Ghi buổi này cho hôm nay
        </Link>
      ) : null}

      <SetEntries key={`${session}:${day}`}>
        <WorkoutFlow live={live}>
          {guide.blocks.map((block, index) => (
            <GuideBlock key={block.title} block={block} tone={guide.tone} logging={logging} open={index === 0 && !hasPlan} />
          ))}
        </WorkoutFlow>
      </SetEntries>
    </>
  );
}
