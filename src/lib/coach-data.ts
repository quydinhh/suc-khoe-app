import "server-only";
import { isIll, listCheckinsSince } from "@/lib/checkins";
import { addDays } from "@/lib/dates";
import { listPlanDays } from "@/lib/plan/week";
import { getHeart } from "@/lib/profile";
import { now } from "@/lib/today";
import { getCycle, listActivities, listLogsSince } from "@/lib/training-log";
import { dailyNotes, isHardTomorrow, isStrained, unrecovered, type CoachNote } from "@/lib/training/coach";
import type { Heart } from "@/lib/training/conditioning";
import type { Cycle } from "@/lib/training/cycle";
import { EXERCISES } from "@/lib/training/exercises";
import { liftTargets, type LiftTarget } from "@/lib/training/next";
import { illnessOn, type Illness } from "@/lib/training/illness";
import { illnessAdvice, morningState, tiredDays, trainingAdvice, type Advice } from "@/lib/training/readiness";
import { isUnusual, usualBefore, type Usual } from "@/lib/training/usual";
import type { DailyCheckin, PlanDay } from "@/db/schema";

/** How far back the coach looks for the last time an exercise was done. */
const HISTORY_DAYS = 120;

export type CoachToday = {
  /** The last week's plan and tomorrow's, oldest first. */
  days: PlanDay[];
  cycle: Cycle;
  notes: CoachNote[];
  advice: Advice | null;
  illness: Illness | null;
  /** What this morning's numbers compare with. */
  usual: Usual;
  lifts: LiftTarget[];
  activities: Awaited<ReturnType<typeof listActivities>>;
  heart: Heart;
  logs: Awaited<ReturnType<typeof listLogsSince>>;
};

/** Everything the coach has to say about today. `plan` and `checkin` are today's rows; the plan must exist already. */
export async function coachToday(plan: PlanDay | null, checkin: DailyCheckin | undefined): Promise<CoachToday> {
  const { day, time } = now();
  const [days, checkins, activities, logs, cycle, heart] = await Promise.all([
    listPlanDays(addDays(day, -7), addDays(day, 1)),
    listCheckinsSince(addDays(day, -HISTORY_DAYS)),
    listActivities(day),
    listLogsSince(addDays(day, -HISTORY_DAYS)),
    getCycle(day, day),
    getHeart(day),
  ]);

  const trains = plan !== null && !plan.busy && !plan.done;
  const usual = usualBefore(day, checkins);
  const illness = illnessOn(day, checkins);
  const advice = isIll(illness)
    ? illnessAdvice(illness.days)
    : trains
      ? trainingAdvice(
          plan.session,
          morningState(day, checkins, {
            strained: isStrained(day, days, logs, activities, heart),
            heavyLegs: unrecovered(activities, heart, day, time, plan.session) !== null,
            hardTomorrow: isHardTomorrow(day, days),
            unusual: isUnusual(checkin, usual),
          }),
          cycle.light,
        )
      : null;
  const earlier = logs.filter((log) => log.day < day);
  const lifts = plan && !plan.busy ? liftTargets(plan.session, { history: earlier, day, level: advice?.level ?? null, cycle, tired: tiredDays(checkins) }) : [];
  const increases = lifts.filter(({ suggestion }) => suggestion.kind === "increase").map(({ exercise }) => EXERCISES[exercise].name);

  return { days, cycle, notes: dailyNotes({ day, time, days, nights: checkins, workouts: activities, heart, logs, increases }), advice, illness, usual, lifts, activities, heart, logs };
}
