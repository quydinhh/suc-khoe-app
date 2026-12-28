import type { Metadata } from "next";
import { Suspense } from "react";
import { RowLink, Rows } from "@/components/rows";
import { SessionIcon } from "@/components/session-badge";
import { Card } from "@/components/ui";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, formatDayVi, weekStart } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import { listPlanDays } from "@/lib/plan/week";
import { today } from "@/lib/today";
import { HISTORY_DAYS, listActivities, listLogsSince } from "@/lib/training-log";
import { pastWeeks, type PastWeek } from "@/lib/training/history";
import { PartSkeleton, ProgressStage } from "../parts";

export const metadata: Metadata = { title: "Lịch sử" };

/** Weeks listed before asking for more. */
const SHOWN = 4;

export default function HistoryPage() {
  return (
    <>
      <ProgressStage part="Lịch sử" />
      <Suspense fallback={<PartSkeleton />}>
        <History />
      </Suspense>
    </>
  );
}

async function History() {
  await requireOwner();
  const day = today();
  // From a Monday, or the oldest week would look like a lazy one.
  const from = weekStart(addDays(day, DAYS_IN_WEEK - HISTORY_DAYS));
  const [plan, logs, activities] = await Promise.all([listPlanDays(from, day), listLogsSince(from, day), listActivities(day)]);
  const weeks = pastWeeks(
    plan,
    logs,
    activities.filter((activity) => activity.day >= from),
  );
  const monday = weekStart(day);
  const older = weeks.slice(SHOWN);
  if (weeks.length === 0) {
    return (
      <Card>
        <h2 className="font-semibold">Chưa có buổi nào</h2>
        <p className="mt-1 text-sm text-muted">Buổi tập, trận đấu và buổi chạy đã xong sẽ nằm ở đây.</p>
      </Card>
    );
  }
  return (
    <>
      {weeks.slice(0, SHOWN).map((week) => (
        <Week key={week.monday} week={week} thisWeek={monday} />
      ))}
      {older.length > 0 ? (
        <details className="group/older">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center text-sm font-semibold text-accent group-open/older:hidden [&::-webkit-details-marker]:hidden">
            Xem thêm {older.length} tuần
          </summary>
          <div className="flex flex-col gap-3">
            {older.map((week) => (
              <Week key={week.monday} week={week} thisWeek={monday} />
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}

function Week({ week: { monday, sessions }, thisWeek }: { week: PastWeek; thisWeek: string }) {
  const title =
    monday === thisWeek ? "Tuần này" : monday === addDays(thisWeek, -DAYS_IN_WEEK) ? "Tuần trước" : `${formatDayMonth(monday)} – ${formatDayMonth(addDays(monday, DAYS_IN_WEEK - 1))}`;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1 pt-2">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm text-muted">{sessions.length} buổi</span>
      </div>
      <Rows>
        {sessions.map(({ day, session, numbers: [main, second] }) => (
          <RowLink
            key={`${day}:${session}`}
            href={`/workouts/${session}?day=${day}&back=history`}
            icon={<SessionIcon session={session} />}
            title={SESSION_LABEL[session]}
            note={formatDayVi(day)}
            value={
              main ? (
                <span className="tabular-nums">
                  <span className="block text-foreground">{main}</span>
                  {second ? <span className="block text-sm">{second}</span> : null}
                </span>
              ) : (
                "Chưa có số"
              )
            }
          />
        ))}
      </Rows>
    </section>
  );
}
