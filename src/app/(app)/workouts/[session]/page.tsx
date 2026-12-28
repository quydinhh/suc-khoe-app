import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdviceNote } from "@/components/advice-note";
import { SessionScene } from "@/components/figure";
import { Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { openedFrom } from "@/components/tabs";
import { buttonClass, Card } from "@/components/ui";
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
import { formatMinutes, formatRest, formatTarget, guideFor, type Block } from "@/lib/training/guides";
import { loggableExercises, loggerSetup, type LoggerContext } from "@/lib/training/logger-options";
import { morningState, tiredDays, trainingAdvice, type Advice } from "@/lib/training/readiness";
import { isUnusual, usualBefore } from "@/lib/training/usual";
import { isStillOn, now as clock, today } from "@/lib/today";
import { CardioPage } from "./cardio-page";
import type { SetsInput } from "./actions";
import { GuideBlock, GuideItems } from "./guide-block";
import { Lifts, type LiftItem } from "./lifts";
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

async function loadLogging(day: string, session: SetsInput["session"], level: LoggerContext["level"], cycle: Cycle): Promise<LoggerContext> {
  const [history, logged, checkins, lastLift] = await Promise.all([
    listLogsBefore(day, loggableExercises(session)),
    listLogsOn(day),
    listCheckinsSince(addDays(day, -HISTORY_DAYS)),
    lastLiftBefore(day),
  ]);
  return { day, history, logged, level, cycle, tired: tiredDays(checkins), lastLift };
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

const hasLifts = (block: Block) => block.kind === "exercises" && block.items.some((item) => item.alternatives);

function liftItems(blocks: readonly Block[], logging: LoggerContext): LiftItem[] {
  const items = blocks.flatMap((block) => (block.kind === "exercises" && hasLifts(block) ? block.items : []));
  return items.map((item) => ({
    ...loggerSetup(item, logging),
    exercise: item.exercise,
    target: [formatTarget(item.target), item.rest ? `nghỉ ${formatRest(item.rest)}` : null].filter(Boolean).join(", "),
    notes: Object.fromEntries((item.alternatives ?? []).map(({ exercise, when }) => [exercise, when])),
  }));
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
  const logging = day !== null && day <= now && isStrength(session) ? await loadLogging(day, session, advice?.level ?? null, cycle) : null;
  const guide = guideFor(session, cycle, advice?.level ?? null);

  const week = session === "rest" || session === "football" || day === null || day < cycle.anchor ? null : cycle.light ? "Tuần nhẹ" : `Tuần ${cycle.week}/${CYCLE_WEEKS}`;
  const when = day ? [formatDayVi(day), week].filter(Boolean).join(" · ") : null;
  const effort = guide.minutes ? `${formatMinutes(guide.minutes)}, ${guide.effort}` : null;
  const note = moved ? (
    <p role="status" className="mb-2 rounded-2xl bg-accent/10 px-3.5 py-2.5 text-sm">
      {moved}
    </p>
  ) : null;

  const usual = live ? { href: "/", label: "Hôm nay" } : day === null ? { href: "/exercises", label: "Giáo án" } : { href: "/plan", label: "Lịch tuần" };
  const back = openedFrom(query.back, usual);
  const here = `?${new URLSearchParams({ session, ...(day ? { day } : {}), ...(typeof query.back === "string" ? { back: query.back } : {}) })}`;
  const start =
    day === null && session !== "rest" ? (
      <Link href={`/workouts/${session}?day=${now}`} className={buttonClass("main")}>
        Ghi buổi này cho hôm nay
      </Link>
    ) : day !== null && day > now && isEditableDay(day, now) && isFreeSession(session) && session !== "rest" ? (
      <TrainEarly session={session} from={day} />
    ) : null;

  if (logging && isStrength(session)) {
    return (
      <Lifts
        key={`${session}:${day}`}
        day={logging.day}
        session={session}
        live={live}
        back={back}
        items={liftItems(guide.blocks, logging)}
        title={SESSION_LABEL[session]}
        subtitle={when ?? ""}
        advice={
          <>
            {note}
            {effort ? <p className="text-sm text-muted">{effort}</p> : null}
            {advice ? <AdviceNote advice={advice} /> : null}
          </>
        }
      >
        <Rows>
          {guide.blocks.map((block) => (hasLifts(block) ? null : <GuideBlock key={block.title} block={block} from={here} />))}
        </Rows>
      </Lifts>
    );
  }

  if (isCardioSession(session)) {
    return (
      <CardioPage
        day={day}
        when={when}
        back={back}
        session={session}
        workouts={workouts}
        heart={heart}
        today={now}
        level={advice?.level ?? null}
        cycle={cycle}
        effort={effort}
        advice={advice ? <AdviceNote advice={advice} /> : null}
        notice={
          <>
            {note}
            {start}
          </>
        }
        guide={
          <Rows key="guide">
            {guide.blocks.map((block) => (
              <GuideBlock key={block.title} block={block} from={here} />
            ))}
          </Rows>
        }
      />
    );
  }

  return (
    <>
      <Stage opened>
        <StageBar back={back} />
        <SessionScene session={session}>
          {when ? <p className="text-sm text-muted">{when}</p> : null}
          <StageTitle>{session === "rest" ? "Ngày nghỉ" : SESSION_LABEL[session]}</StageTitle>
          {effort ? <p className="mt-1 text-sm text-muted">{effort}</p> : null}
        </SessionScene>
        {advice ? (
          <div className="mt-2">
            <AdviceNote advice={advice} />
          </div>
        ) : null}
      </Stage>
      {note}
      {start}
      {session === "rest" ? (
        guide.blocks.map((block) => (
          <Card key={block.title} className="pb-1.5!">
            <h2 className="font-semibold">{block.title}</h2>
            <GuideItems block={block} from={here} />
          </Card>
        ))
      ) : (
        <>
          {guide.blocks.filter(hasLifts).map((block) => (
            <Card key={block.title} className="py-1!">
              <GuideItems block={block} from={here} />
            </Card>
          ))}
          <Rows>
            {guide.blocks.map((block) => (hasLifts(block) ? null : <GuideBlock key={block.title} block={block} from={here} />))}
          </Rows>
        </>
      )}
    </>
  );
}
