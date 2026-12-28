import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CoachNotes } from "@/components/coach-notes";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { ExportButton } from "@/components/export-button";
import { SessionIcon } from "@/components/session-badge";
import { Sparkline } from "@/components/sparkline";
import { Stage, StageTitle } from "@/components/stage";
import { Card } from "@/components/ui";
import type { Activity, DailyCheckin } from "@/db/schema";
import { isBackupDue } from "@/lib/backup";
import { listCheckinsSince } from "@/lib/checkins";
import { getCycleReview } from "@/lib/cycle-data";
import { weightNear, type Weight } from "@/lib/body";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, formatDayShortVi, formatDayVi, weekStart } from "@/lib/dates";
import { lastExportDay } from "@/lib/export";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { getWeek, listPlanDays } from "@/lib/plan/week";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import { listWeights } from "@/lib/profile";
import { setupDay } from "@/lib/setup";
import { today } from "@/lib/today";
import { getCycle, listActivities, listLogsSince } from "@/lib/training-log";
import { weekStats, weekVerdict, type WeekStats } from "@/lib/training/coach";
import { matchDistances, runSpeeds } from "@/lib/training/conditioning";
import { lastBuilt } from "@/lib/training/cycle";
import { EXERCISES } from "@/lib/training/exercises";
import { liftHistories, type LiftHistory } from "@/lib/training/lifts";
import { LOADS } from "@/lib/training/loads";
import { workingSets } from "@/lib/training/progression";
import { formatActivity, formatLog } from "@/lib/training/results";
import {
  daysMissing,
  formatBeats,
  formatChange,
  formatMinutes,
  formatMs,
  formatSessions,
  formatSinceNoon,
  LONGEST_RANGE,
  measureTrend,
  minutesSinceNoon,
  sessionsPerWeek,
  sessionTrend,
  spreadOf,
  TREND_RANGES,
  type Point,
} from "@/lib/trends";
import { WeightCard } from "../profile/weight-card";
import { CycleReviewCard } from "./cycle-review";
import { TrendCard, TrendRows, type TrendRange, type TrendRow } from "./trend-card";

export const metadata: Metadata = { title: "Tiến bộ" };

const HISTORY_DAYS = 120;
/** Past sessions listed per lift, and matches and runs, before asking for more. */
const SHOWN = 8;

export default function ProgressPage() {
  return (
    <>
      <Stage>
        <StageTitle>Tiến bộ</StageTitle>
      </Stage>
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
  const [week, past, logs, activities, firstDay, lastExport, weights, checkins] = await Promise.all([
    getWeek(monday, day),
    listPlanDays(addDays(monday, -LONGEST_RANGE * DAYS_IN_WEEK), addDays(monday, -1)),
    listLogsSince(addDays(day, -HISTORY_DAYS)),
    listActivities(day, HISTORY_DAYS),
    setupDay(),
    lastExportDay(),
    listWeights(addDays(day, -HISTORY_DAYS)),
    listCheckinsSince(addDays(day, 1 - LONGEST_RANGE * DAYS_IN_WEEK)),
  ]);
  // Up to the same weekday, or every week would look like a bad one until Sunday.
  const lastWeek = past.filter((row) => row.day >= lastMonday && row.day <= addDays(day, -DAYS_IN_WEEK));
  const days = week?.days ?? [];
  const current = weekStats(days, logs, activities);
  const previous = lastWeek.length > 0 ? weekStats(lastWeek, logs, activities) : null;
  // The first week was planned from Monday on, whatever day the app was set up.
  const verdict = weekVerdict(days.filter((row) => row.done || row.day >= firstDay), day, activities);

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
        {current.barLeftOut ? <p className="text-xs text-muted">Bài nhập tạ mỗi bên chưa tính thanh đòn.</p> : null}
        {previous && day < addDays(monday, DAYS_IN_WEEK - 1) ? <p className="text-xs text-muted">Tuần trước chỉ tính tới {formatDayVi(day).split(",")[0]}.</p> : null}
        {verdict.length > 0 ? <CoachNotes notes={verdict} /> : null}
      </Card>
      <Suspense>
        <LastCycle day={day} />
      </Suspense>
      {isBackupDue(lastExport, day) ? <Backup last={lastExport} /> : null}
      <Trends day={day} checkins={checkins} perWeek={sessionsPerWeek({ firstDay, today: day, weeks: LONGEST_RANGE }, past, logs, activities)} />
      <WeightCard today={day} weights={weights} />
      <Lifts lifts={liftHistories(logs)} weights={weights} />
      <Workouts activities={activities} today={day} />
    </>
  );
}

async function LastCycle({ day }: { day: string }) {
  const cycle = await getCycle(day, day);
  const built = lastBuilt(cycle);
  return built && <CycleReviewCard review={await getCycleReview(built)} open={cycle.light} />;
}

const MEASURES = [
  { label: "Giấc ngủ đêm", read: (row: DailyCheckin) => row.sleepMinutes, format: formatMinutes },
  { label: "Nhịp tim nghỉ", read: (row: DailyCheckin) => row.restingHr, format: formatBeats },
  { label: "HRV", read: (row: DailyCheckin) => row.hrvMs, format: formatMs },
];

/** How regular the nights start says more than whether they start later. */
function bedtimeRow(known: readonly Point[], day: string, weeks: number): TrendRow {
  const label = "Giờ đi ngủ";
  const trend = measureTrend(known, day, weeks);
  const spread = spreadOf(known, day, weeks);
  if (!trend || spread === null) return { label, value: "–", note: `Cần thêm ${daysMissing(known, day, weeks)} sáng có số`, line: [] };
  // Two hours high, or a few minutes would look like a bad week.
  return { label, value: formatSinceNoon(trend.average), note: `Thường lệch ${formatMinutes(spread)}`, line: trend.line, minSpan: 120 / Math.max(...trend.line.map(({ value }) => value)) };
}

function Trends({ day, checkins, perWeek }: { day: string; checkins: readonly DailyCheckin[]; perWeek: readonly Point[] }) {
  const measures = MEASURES.map((measure) => ({
    ...measure,
    known: checkins.flatMap((row) => {
      const value = measure.read(row);
      return value === null ? [] : [{ day: row.day, value }];
    }),
  }));
  const bedtimes = checkins.flatMap((row) => (row.bedTime === null ? [] : [{ day: row.day, value: minutesSinceNoon(row.bedTime) }]));
  const ranges: TrendRange[] = TREND_RANGES.map(({ weeks, label }) => {
    const training = sessionTrend(perWeek.slice(-weeks));
    const rows: TrendRow[] = [
      {
        label: "Buổi tập mỗi tuần",
        value: training ? formatSessions(training.average) : "–",
        note: !training ? "Cần một tuần trọn vẹn" : training.change === null ? `Tính ${training.count} tuần đã xong` : formatChange(training.change, formatSessions),
        line: training?.line ?? [],
        // One session more or less is an ordinary week.
        minSpan: 0.6,
      },
      ...measures.map(({ label, known, format }) => {
        const trend = measureTrend(known, day, weeks);
        return {
          label,
          value: trend ? format(trend.average) : "–",
          note: !trend ? `Cần thêm ${daysMissing(known, day, weeks)} sáng có số` : trend.change === null ? `Tính ${trend.count} sáng có số` : formatChange(trend.change, format),
          line: trend?.line ?? [],
        };
      }),
      bedtimeRow(bedtimes, day, weeks),
    ];
    const first = measures.flatMap(({ known }) => known.slice(0, 1).map((point) => point.day)).sort()[0];
    const short = first !== undefined && first > addDays(day, (1 - weeks) * DAYS_IN_WEEK);
    return { label, rows, note: short ? `Số liệu có từ ${formatDayMonth(first)}.` : null };
  });
  if (ranges.every(({ rows }) => rows.every(({ line }) => line.length === 0))) {
    return (
      <Card>
        <h2 className="font-semibold">Xu hướng</h2>
        <p className="mt-1 text-sm text-muted">Có sau 7 sáng nhập số liệu đồng hồ.</p>
      </Card>
    );
  }
  return <TrendCard ranges={ranges} />;
}

function Backup({ last }: { last: string | null }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Bản sao dữ liệu</h2>
        <span className="text-sm text-muted">{last === null ? "Chưa có" : `Lần cuối ${formatDayMonth(last)}`}</span>
      </div>
      <ExportButton />
    </Card>
  );
}

const number = new Intl.NumberFormat("vi-VN");
const ratio = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

/** "2/3 buổi đủ số" when a sum leaves some of the matches and runs out. */
const coverage = (known: number, { workouts: { total } }: WeekStats) => (known < total ? `${known}/${total} buổi đủ số` : null);

function WeekTiles({ current, previous }: { current: WeekStats; previous: WeekStats | null }) {
  // Nothing known is not the same as zero.
  const sum = (value: number, known: number, unit: string) => (value === 0 && known === 0 && current.workouts.total > 0 ? "–" : `${number.format(value)} ${unit}`);
  const before = (value: number, known: number, week: WeekStats) => [number.format(value), coverage(known, week)].filter(Boolean).join(", ");
  const tiles: { label: string; value: string; note?: string | null; before: string | null }[] = [
    { label: "Đã tập", value: `${current.done}/${current.planned} buổi`, note: current.extra > 0 ? `Thêm ${current.extra} buổi ngoài lịch` : null, before: previous ? `${previous.done} buổi` : null },
    { label: "Tạ đã nâng", value: `${number.format(current.tonnage)} kg`, before: previous ? number.format(previous.tonnage) : null },
    { label: "Phút cường độ cao", value: sum(current.hardMinutes, current.workouts.withZones, "phút"), note: coverage(current.workouts.withZones, current), before: previous ? before(previous.hardMinutes, previous.workouts.withZones, previous) : null },
    // The watch estimates these from the pulse.
    { label: "Calo khi đá và chạy", value: sum(current.calories, current.workouts.withCalories, "kcal").replace(/^(?=[1-9])/, "≈ "), note: coverage(current.workouts.withCalories, current), before: previous ? before(previous.calories, previous.workouts.withCalories, previous) : null },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-2xl bg-fill px-3 py-2.5">
          <dt className="text-xs text-muted">{tile.label}</dt>
          <dd className="text-lg font-bold">{tile.value}</dd>
          {tile.note ? <dd className="text-xs text-muted">{tile.note}</dd> : null}
          {tile.before === null ? null : <dd className="text-xs text-muted">Tuần trước {tile.before}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Lifts({ lifts, weights }: { lifts: LiftHistory[]; weights: readonly Weight[] }) {
  return (
    <Card>
      <h2 className="font-semibold">Mức tạ từng bài</h2>
      {lifts.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Chưa có bài nào.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {lifts.map((lift) => (
            <li key={lift.exercise}>
              <Lift lift={lift} weights={weights} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Lift({ lift, weights }: { lift: LiftHistory; weights: readonly Weight[] }) {
  const newest = [...lift.logs].reverse();
  const [first, latest] = [lift.trend[0], lift.trend[lift.trend.length - 1]];
  const change = latest.value - first.value;
  const load = LOADS[lift.exercise];
  const unit = load.kind === "weight" && load.hint.startsWith("mỗi") ? `kg ${load.hint}` : "kg";
  // A day of long sets has no estimate, so the number can be older than the newest log.
  const when = latest.day === newest[0].day ? "" : ` (${formatDayMonth(latest.day)})`;
  // Only where the number is the whole load: a machine or a bar of unknown weight compares with nothing.
  const body = lift.basis === "max" && load.kind === "weight" && load.bar ? weightNear(weights, latest.day) : null;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <ExerciseThumb id={lift.exercise} className="h-12 w-12" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{EXERCISES[lift.exercise].name}</span>
          <span className="block text-sm text-muted">{formatLog({ ...newest[0], sets: workingSets(newest[0].sets) })}</span>
        </span>
        <Sparkline trend={lift.trend} className="text-accent" />
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2 pb-3 text-sm">
        {lift.basis === "amount" ? null : (
          <p>
            {lift.basis === "max" ? "Ước tính nâng được tối đa một lần khoảng" : "Mức nặng nhất buổi gần nhất:"} {number.format(latest.value)} {unit}{when}
            {body === null ? "" : `, bằng ${ratio.format(latest.value / body)} lần cân nặng`}
            {change === 0 ? "" : `, ${change > 0 ? "tăng" : "giảm"} ${number.format(Math.abs(change))} kg từ ${formatDayMonth(first.day)}`}.
          </p>
        )}
        <Rows className="divide-y divide-border rounded-2xl bg-fill px-3">
          {newest.map((log) => (
            <li key={log.day} className="flex items-baseline justify-between gap-3 py-2">
              <span className="shrink-0 text-muted">{formatDayShortVi(log.day)}</span>
              <span className="text-right font-medium tabular-nums">{formatLog(log)}</span>
            </li>
          ))}
        </Rows>
      </div>
    </details>
  );
}

/** In km/h. The watch works out treadmill speed from the arms, so less than this may be its own error. */
const CLEAR_SPEED = 1;
const formatMetres = (metres: number) => `${Math.round(metres)} m`;

/** Whether the owner lasts longer: how fast the runs got, and how much ground a match covers. */
function Endurance({ activities, today }: { activities: readonly Activity[]; today: string }) {
  const speeds = runSpeeds(activities);
  const distances = matchDistances(activities);
  const [first, last] = [speeds[0], speeds[speeds.length - 1]];
  const trend = measureTrend(distances, today, LONGEST_RANGE);
  const rows: TrendRow[] = [];
  if (speeds.length > 0) {
    const change = last.value - first.value;
    rows.push({
      label: "Tốc độ nhanh nhất khi chạy mô phỏng",
      value: `${ratio.format(last.value)} km/h`,
      note: speeds.length === 1 ? "Tính 3 buổi" : Math.abs(change) < CLEAR_SPEED ? `Gần như ngày ${formatDayMonth(first.day)}` : `${change > 0 ? "Tăng" : "Giảm"} ${ratio.format(Math.abs(change))} km/h từ ${formatDayMonth(first.day)}`,
      line: speeds,
    });
  }
  if (trend) {
    rows.push({
      label: "Quãng đường mỗi phút trong trận",
      value: formatMetres(trend.average),
      note: trend.change === null ? `Tính ${trend.count} trận` : formatChange(trend.change, formatMetres),
      line: trend.line,
    });
  }
  return rows.length > 0 ? <TrendRows rows={rows} /> : null;
}

/** The newest rows of a list, the others once asked for. */
function Rows({ children, className }: { children: ReactNode[]; className: string }) {
  const more = children.length - SHOWN;
  return (
    <>
      <ul className={className}>{children.slice(0, SHOWN)}</ul>
      {more > 0 ? (
        <details>
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">Xem thêm {more} buổi</summary>
          <ul className={className}>{children.slice(SHOWN)}</ul>
        </details>
      ) : null}
    </>
  );
}

function Workouts({ activities, today }: { activities: readonly Activity[]; today: string }) {
  return (
    <Card>
      <h2 className="font-semibold">Trận đấu và buổi chạy</h2>
      <Endurance activities={activities} today={today} />
      {activities.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Chưa có buổi nào.</p>
      ) : (
        <Rows className="mt-1 divide-y divide-border">
          {activities.map((activity) => (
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
        </Rows>
      )}
    </Card>
  );
}
