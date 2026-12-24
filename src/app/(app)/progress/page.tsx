import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CoachNotes } from "@/components/coach-notes";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { SessionIcon } from "@/components/session-badge";
import { Sparkline } from "@/components/sparkline";
import { Card } from "@/components/ui";
import type { Activity } from "@/db/schema";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, formatDayShortVi, weekStart } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { getWeek, listPlanDays } from "@/lib/plan/week";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import { today } from "@/lib/today";
import { listActivities, listLogsSince } from "@/lib/training-log";
import { weekStats, weekVerdict, type WeekStats } from "@/lib/training/coach";
import { EXERCISES } from "@/lib/training/exercises";
import { liftHistories, type LiftHistory } from "@/lib/training/lifts";
import { countsPerSide, LOADS } from "@/lib/training/loads";
import { workingSets } from "@/lib/training/progression";
import { formatActivity, formatLog } from "@/lib/training/results";

export const metadata: Metadata = { title: "Tiến bộ" };

const HISTORY_DAYS = 120;
/** Past sessions listed per lift, and matches and runs listed in all. */
const SHOWN = 8;

export default function ProgressPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Tiến bộ</h1>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <Progress />
      </Suspense>
    </>
  );
}

async function Progress() {
  await requireOwner();
  const day = today();
  const monday = weekStart(day);
  const lastMonday = addDays(monday, -DAYS_IN_WEEK);
  const [week, lastWeek, logs, activities] = await Promise.all([
    getWeek(monday, day),
    listPlanDays(lastMonday, addDays(monday, -1)),
    listLogsSince(addDays(day, -HISTORY_DAYS)),
    listActivities(day, HISTORY_DAYS),
  ]);
  const days = week?.days ?? [];
  const current = weekStats(days, logs, activities);
  const previous = lastWeek.length > 0 ? weekStats(lastWeek, logs, activities) : null;
  const verdict = weekVerdict(days, day);

  return (
    <>
      <Card className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Tuần này</h2>
          <span className="text-sm text-muted">
            {formatDayMonth(monday)} – {formatDayMonth(addDays(monday, DAYS_IN_WEEK - 1))}
          </span>
        </div>
        <WeekTiles current={current} previous={previous} />
        {verdict.length > 0 ? <CoachNotes notes={verdict} /> : null}
      </Card>
      <Lifts lifts={liftHistories(logs)} />
      <Workouts activities={activities} />
    </>
  );
}

const number = new Intl.NumberFormat("vi-VN");

function WeekTiles({ current, previous }: { current: WeekStats; previous: WeekStats | null }) {
  const tiles = [
    { label: "Đã tập", value: `${current.done}/${current.planned} buổi`, before: previous ? `${previous.done}/${previous.planned}` : null },
    { label: "Tạ đã nâng", value: `${number.format(current.tonnage)} kg`, before: previous ? number.format(previous.tonnage) : null },
    { label: "Phút cường độ cao", value: `${current.hardMinutes} phút`, before: previous ? String(previous.hardMinutes) : null },
    { label: "Calo khi đá và chạy", value: `${number.format(current.calories)} kcal`, before: previous ? number.format(previous.calories) : null },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-xl bg-background px-3 py-2.5">
          <dt className="text-xs text-muted">{tile.label}</dt>
          <dd className="text-lg font-bold">{tile.value}</dd>
          {tile.before === null ? null : <dd className="text-xs text-muted">Tuần trước {tile.before}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Lifts({ lifts }: { lifts: LiftHistory[] }) {
  return (
    <Card>
      <h2 className="font-semibold">Mức tạ từng bài</h2>
      {lifts.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Chưa có bài nào.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {lifts.map((lift) => (
            <li key={lift.exercise}>
              <Lift lift={lift} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Lift({ lift }: { lift: LiftHistory }) {
  const newest = [...lift.logs].reverse();
  const values = lift.trend.map(({ value }) => value);
  const change = values[values.length - 1] - values[0];
  const best = lift.basis === "amount" ? null : values[values.length - 1];
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <ExerciseThumb id={lift.exercise} className="h-12 w-12" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{EXERCISES[lift.exercise].name}</span>
          <span className="block text-sm text-muted">{formatLog({ ...newest[0], sets: workingSets(newest[0].sets) })}</span>
        </span>
        <Sparkline values={values} className="text-strength" />
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2 pb-3 text-sm">
        {best === null ? null : (
          <p>
            {lift.basis === "max" ? "Ước tính nâng được tối đa một lần khoảng" : "Mức nặng nhất buổi gần nhất:"} {number.format(best)} {countsPerSide(LOADS[lift.exercise]) ? "kg mỗi bên" : "kg"}
            {values.length > 1 && change !== 0 ? `, ${change > 0 ? "tăng" : "giảm"} ${number.format(Math.abs(change))} kg trong ${HISTORY_DAYS} ngày qua` : ""}.
          </p>
        )}
        <ul className="divide-y divide-border rounded-xl bg-background px-3">
          {newest.slice(0, SHOWN).map((log) => (
            <li key={log.day} className="flex items-baseline justify-between gap-3 py-2">
              <span className="shrink-0 text-muted">{formatDayShortVi(log.day)}</span>
              <span className="text-right font-medium tabular-nums">{formatLog(log)}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function Workouts({ activities }: { activities: readonly Activity[] }) {
  return (
    <Card>
      <h2 className="font-semibold">Trận đấu và buổi chạy</h2>
      {activities.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Chưa có buổi nào.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {activities.slice(0, SHOWN).map((activity) => (
            <li key={`${activity.day}:${activity.session}`}>
              <Link href={`/workouts/${activity.session}?day=${activity.day}`} className="flex items-center gap-3 py-2.5">
                <SessionIcon session={activity.session} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {SESSION_LABEL[activity.session]}, {formatDayMonth(activity.day)}
                  </span>
                  <span className="block text-sm text-muted">{formatActivity(activity)}</span>
                </span>
                <Chevron className="-rotate-90" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
