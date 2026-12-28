import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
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
import { extraSessions, sessionResult } from "@/lib/training/results";
import { CycleCard } from "./cycle-card";
import { WeekPlanner, type PlannerDay } from "./week-planner";

export const metadata: Metadata = { title: "Lịch tuần" };

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <>
      <Stage>
        <StageTitle>Lịch tuần</StageTitle>
      </Stage>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <PlanContent searchParams={searchParams} />
      </Suspense>
    </>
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
  const name = monday === thisMonday ? "Tuần này" : monday === addDays(thisMonday, DAYS_IN_WEEK) ? "Tuần sau" : null;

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

  return (
    <>
      <nav aria-label="Chọn tuần" className="flex items-center justify-between gap-2">
        <WeekLink href={href(previous)} label="Tuần trước" direction="previous" />
        <p className="text-center text-sm">
          <span className="font-semibold">
            {formatDayMonth(monday)} – {formatDayMonth(sunday)}
          </span>
          {name ? <span className="block text-xs text-muted">{name}</span> : null}
        </p>
        {monday < lastMonday ? <WeekLink href={href(next)} label="Tuần sau" direction="next" /> : <span className="h-11 w-11" />}
      </nav>

      {week && monday >= cycle.anchor ? <CycleCard cycle={cycle} /> : null}

      {week ? (
        // Keyed by week and date so yesterday's "đã báo nghỉ" message does not greet the owner today.
        <WeekPlanner
          key={`${monday}:${now}`}
          monday={monday}
          cycle={cycle}
          days={days}
          notes={notes.map((note) => noteText(note, monday, cycle.light))}
          editable={monday >= thisMonday}
        />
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
      className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-muted"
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
