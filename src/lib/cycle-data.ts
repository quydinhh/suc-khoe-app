import "server-only";
import { listCheckinsSince } from "@/lib/checkins";
import { daysBetween } from "@/lib/dates";
import { listPlanDays } from "@/lib/plan/week";
import { setupDay } from "@/lib/setup";
import { listActivities, listLogsSince } from "@/lib/training-log";
import { buildingDays, cycleNumbered, type Cycle } from "@/lib/training/cycle";
import { reviewCycle, type CycleReview } from "@/lib/training/cycle-review";
import { tiredDays } from "@/lib/training/readiness";

/** Works out a review from the records of its cycle and the one before, however long ago. Nothing of it is stored. */
export async function getCycleReview(cycle: Cycle): Promise<CycleReview> {
  const [from, to] = buildingDays(cycle);
  const [earlier, earlierEnd] = cycle.number > 1 ? buildingDays(cycleNumbered(cycle.number - 1, cycle)) : [from, null];
  const [days, logs, activities, checkins, firstDay] = await Promise.all([
    listPlanDays(from, to),
    listLogsSince(from, to),
    listActivities(to, daysBetween(earlier, to)),
    listCheckinsSince(earlier, to),
    setupDay(),
  ]);
  const recordsOf = (isIn: (day: string) => boolean) => ({
    workouts: activities.filter((row) => isIn(row.day)),
    nights: checkins.flatMap((row) => (isIn(row.day) ? (row.sleepMinutes ?? []) : [])),
  });
  return reviewCycle({
    cycle,
    // The first week was planned from Monday on, whatever day the app was set up.
    days: days.filter((row) => row.done || row.day >= firstDay),
    logs,
    tired: tiredDays(checkins),
    now: recordsOf((day) => day >= from),
    before: recordsOf((day) => earlierEnd !== null && day <= earlierEnd),
  });
}
