import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RowLink } from "@/components/rows";
import { Stage, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, isIsoDay, weekStart } from "@/lib/dates";
import { noteText } from "@/lib/plan/changes";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import type { DaysOff } from "@/lib/plan/days-off";
import { daysOff, getWeek, lastEditableMonday } from "@/lib/plan/week";
import { today } from "@/lib/today";
import { getCycle, listActivities, listLogsSince } from "@/lib/training-log";
import { summarizeWeek } from "@/lib/training/guides";
import { extraSessions, sessionResult } from "@/lib/training/results";
import { CycleProgress, NextCycleRow } from "./cycle-card";
import { WeekOverview } from "./week-overview";
import { WeekPlanner, type PlannerDay } from "./week-planner";

export const metadata: Metadata = { title: "Lịch tuần" };

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <Suspense
      fallback={
        <>
          <Stage>
            <StageTitle>Lịch tuần</StageTitle>
            <div className="h-55" />
          </Stage>
          <div aria-busy="true" className="h-96 animate-pulse rounded-[22px] bg-surface" />
        </>
      }
    >
      <PlanContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PlanContent({ searchParams }: Pick<PageProps<"/plan">, "searchParams">) {
  await requireOwner();
  const now = today();
  const thisMonday = weekStart(now);
  const lastMonday = lastEditableMonday(now);

  const requested = (await searchParams).week;
  const requestedMonday = typeof requested === "string" && isIsoDay(requested) ? weekStart(requested) : thisMonday;
  const monday = requestedMonday > lastMonday ? lastMonday : requestedMonday;
  const sunday = addDays(monday, DAYS_IN_WEEK - 1);
  const [week, logs, activities, cycle] = await Promise.all([
    getWeek(monday, now),
    listLogsSince(monday, sunday),
    listActivities(sunday, DAYS_IN_WEEK - 1),
    getCycle(monday, now),
  ]);

  const off = week ? await daysOff(week.days, now) : new Map<string, DaysOff>();

  const previous = addDays(monday, -DAYS_IN_WEEK);
  const next = addDays(monday, DAYS_IN_WEEK);
  const href = (target: string) => (target === thisMonday ? "/plan" : `/plan?week=${target}`);
  const name = monday === thisMonday ? "Tuần này" : next === thisMonday ? "Tuần trước" : previous === thisMonday ? "Tuần sau" : "Tuần";

  // A reminder about a day that has already passed is no longer useful.
  const notes = (week?.notes ?? []).filter((note) => !("day" in note) || addDays(monday, note.day) >= now);

  const days: PlannerDay[] = (week?.days ?? []).map((row) => ({
    day: row.day,
    session: row.session,
    football: row.football,
    coach: row.coach,
    busy: row.busy,
    off: off.get(row.day) ?? null,
    manual: row.manual,
    done: row.done,
    isToday: row.day === now,
    reached: row.day <= now,
    result: sessionResult(row, logs, activities),
    extras: extraSessions(row, logs, activities),
  }));

  const summary = summarizeWeek(days, cycle);
  const hours = String(Math.round((summary.minutes / 60) * 2) / 2).replace(".", ",");
  const inCycle = week !== null && monday >= cycle.anchor;

  return (
    <>
      <Stage>
        <div className="flex items-start justify-between gap-3">
          <StageTitle>Lịch tuần</StageTitle>
          <nav aria-label="Chọn tuần" className="flex gap-2">
            <WeekLink href={href(previous)} label="Tuần trước" direction="previous" />
            {monday < lastMonday ? <WeekLink href={href(next)} label="Tuần sau" direction="next" /> : null}
          </nav>
        </div>
        <p className="text-sm text-muted">
          {name}, {formatDayMonth(monday)} – {formatDayMonth(sunday)}
          {week ? (
            <span className="block">
              {summary.done}/{summary.sessions} buổi xong, cả tuần khoảng {hours} giờ
            </span>
          ) : null}
        </p>
        {week ? <WeekOverview days={days} /> : null}
        {inCycle ? <CycleProgress cycle={cycle} /> : null}
      </Stage>

      {week ? (
        // Keyed by week and date so yesterday's "đã báo nghỉ" message does not greet the owner today.
        <WeekPlanner
          key={`${monday}:${now}`}
          monday={monday}
          cycle={cycle}
          days={days}
          notes={notes.map((note) => noteText(note, monday, cycle.light))}
          editable={monday >= thisMonday}
        >
          {inCycle && cycle.light ? <RowLink href="/progress/training" title={`Tổng kết chu kỳ ${cycle.number}`} /> : null}
          {inCycle ? <NextCycleRow cycle={cycle} /> : null}
        </WeekPlanner>
      ) : (
        <Card>
          <p className="text-sm text-muted">Tuần này không có lịch nào được lưu.</p>
        </Card>
      )}
    </>
  );
}

function WeekLink({ href, label, direction }: { href: string; label: string; direction: "previous" | "next" }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex h-11 w-11 items-center justify-center rounded-2xl bg-fill"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={direction === "previous" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
      </svg>
    </Link>
  );
}
