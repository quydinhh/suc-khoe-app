import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { CoachNotes } from "@/components/coach-notes";
import { Chevron, ExerciseThumb } from "@/components/exercise";
import { ExportButton } from "@/components/export-button";
import { Row, Rows } from "@/components/rows";
import { Sparkline } from "@/components/sparkline";
import { Card } from "@/components/ui";
import type { Activity } from "@/db/schema";
import { isBackupDue } from "@/lib/backup";
import { weightNear, type Weight } from "@/lib/body";
import { getCycleReview } from "@/lib/cycle-data";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayMonth, formatDayShortVi, formatDayVi, weekStart } from "@/lib/dates";
import { lastExportDay } from "@/lib/export";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { getWeek, listPlanDays } from "@/lib/plan/week";
import { listWeights } from "@/lib/profile";
import { setupDay } from "@/lib/setup";
import { today } from "@/lib/today";
import { getCycle, HISTORY_DAYS, listActivities, listLogsSince } from "@/lib/training-log";
import { weekStats, weekVerdict, type WeekStats } from "@/lib/training/coach";
import { matchDistances, runSpeeds } from "@/lib/training/conditioning";
import { lastBuilt } from "@/lib/training/cycle";
import { EXERCISES } from "@/lib/training/exercises";
import { liftHistories, type LiftHistory } from "@/lib/training/lifts";
import { LOADS } from "@/lib/training/loads";
import { workingSets } from "@/lib/training/progression";
import { formatLog } from "@/lib/training/results";
import { formatChange, formatSessions, LONGEST_RANGE, measureTrend, sessionsPerWeek, sessionTrend, TREND_RANGES, type Point } from "@/lib/trends";
import { CycleReviewFold } from "../cycle-review";
import { PartSkeleton, ProgressStage } from "../parts";

export const metadata: Metadata = { title: "Tập luyện" };

/** Past sessions listed per lift before asking for more. */
const SHOWN = 8;

export default function TrainingPage() {
  return (
    <>
      <ProgressStage part="Tập luyện" />
      <Suspense fallback={<PartSkeleton />}>
        <Training />
      </Suspense>
    </>
  );
}

async function Training() {
  await requireOwner();
  const day = today();
  const monday = weekStart(day);
  const lastMonday = addDays(monday, -DAYS_IN_WEEK);
  const [week, past, logs, activities, firstDay, lastExport, weights] = await Promise.all([
    getWeek(monday, day),
    listPlanDays(addDays(monday, -LONGEST_RANGE * DAYS_IN_WEEK), addDays(monday, -1)),
    listLogsSince(addDays(day, -HISTORY_DAYS)),
    listActivities(day),
    setupDay(),
    lastExportDay(),
    listWeights(addDays(day, -HISTORY_DAYS)),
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
      <Card className="flex flex-col gap-3 pb-2!">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Tuần này</h2>
          <span className="text-sm text-muted">
            {formatDayMonth(monday)} – {formatDayMonth(addDays(monday, DAYS_IN_WEEK - 1))}
          </span>
        </div>
        <WeekTotals current={current} previous={previous} />
        {current.barLeftOut ? <p className="text-xs text-muted">Bài nhập tạ mỗi bên chưa tính thanh đòn.</p> : null}
        {previous && day < addDays(monday, DAYS_IN_WEEK - 1) ? <p className="text-xs text-muted">Tuần trước chỉ tính tới {formatDayVi(day).split(",")[0]}.</p> : null}
        {verdict.length > 0 ? (
          <div className="border-t border-border">
            <CoachNotes notes={verdict} />
          </div>
        ) : null}
      </Card>
      <Suspense>
        <LastCycle day={day} />
      </Suspense>
      {isBackupDue(lastExport, day) ? <Backup last={lastExport} /> : null}
      <Endurance activities={activities} today={day} perWeek={sessionsPerWeek({ firstDay, today: day, weeks: LONGEST_RANGE }, past, logs, activities)} />
      <Lifts lifts={liftHistories(logs)} weights={weights} />
    </>
  );
}

async function LastCycle({ day }: { day: string }) {
  const cycle = await getCycle(day, day);
  const built = lastBuilt(cycle);
  return built && <CycleReviewFold review={await getCycleReview(built)} open={cycle.light} />;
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

function WeekTotals({ current, previous }: { current: WeekStats; previous: WeekStats | null }) {
  // Nothing known is not the same as zero.
  const sum = (value: number, known: number) => (value === 0 && known === 0 && current.workouts.total > 0 ? "–" : number.format(value));
  const before = (value: number, known: number, week: WeekStats) => [number.format(value), coverage(known, week)].filter(Boolean).join(", ");
  const totals: { label: string; value: string; unit: string; note?: string | null; before: string | null }[] = [
    { label: "Đã tập", value: `${current.done}/${current.planned}`, unit: "buổi", note: current.extra > 0 ? `Thêm ${current.extra} buổi ngoài lịch` : null, before: previous ? `${previous.done} buổi` : null },
    { label: "Tạ đã nâng", value: number.format(current.tonnage), unit: "kg", before: previous ? number.format(previous.tonnage) : null },
    { label: "Cường độ cao", value: sum(current.hardMinutes, current.workouts.withZones), unit: "phút", note: coverage(current.workouts.withZones, current), before: previous ? before(previous.hardMinutes, previous.workouts.withZones, previous) : null },
    // The watch estimates these from the pulse.
    { label: "Calo khi đá và chạy", value: sum(current.calories, current.workouts.withCalories).replace(/^(?=[1-9])/, "≈ "), unit: "kcal", note: coverage(current.workouts.withCalories, current), before: previous ? before(previous.calories, previous.workouts.withCalories, previous) : null },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
      {totals.map(({ label, value, unit, note, before }) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-[2rem] leading-8.5 display">
            {value}
            {value === "–" ? null : <span className="font-sans text-sm font-semibold text-muted"> {unit}</span>}
          </dd>
          {note ? <dd className="text-xs text-muted">{note}</dd> : null}
          {before === null ? null : <dd className="text-xs text-muted">Tuần trước {before}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** In km/h. The watch works out treadmill speed from the arms, so less than this may be its own error. */
const CLEAR_SPEED = 1;
const formatMetres = (metres: number) => `${Math.round(metres)} m`;

/** Whether the owner keeps at it and lasts longer: sessions a week, how fast the runs got, and how much ground a match covers. */
function Endurance({ activities, today, perWeek }: { activities: readonly Activity[]; today: string; perWeek: readonly Point[] }) {
  const speeds = runSpeeds(activities);
  const distances = matchDistances(activities);
  const [first, last] = [speeds[0], speeds[speeds.length - 1]];
  const pace = measureTrend(distances, today, LONGEST_RANGE);
  const regular = sessionTrend(perWeek);
  const lately = sessionTrend(perWeek.slice(-TREND_RANGES[0].weeks));
  const rows: { title: string; value: string; note: string; line: readonly Point[]; minSpan?: number }[] = [
    {
      title: "Buổi tập mỗi tuần",
      value: lately ? formatSessions(lately.average) : "–",
      // Until there is more than the last weeks, both would be the same number.
      note: !regular || !lately ? "Cần một tuần trọn vẹn" : regular.count > lately.count ? `Trung bình ${regular.count} tuần: ${formatSessions(regular.average)}` : `Tính ${lately.count} tuần đã xong`,
      line: regular?.line ?? [],
      // One session more or less is an ordinary week.
      minSpan: 0.6,
    },
  ];
  if (speeds.length > 0) {
    const change = last.value - first.value;
    rows.push({
      title: "Tốc độ nhanh nhất khi chạy mô phỏng",
      value: `${ratio.format(last.value)} km/h`,
      note: speeds.length === 1 ? "Tính 3 buổi" : Math.abs(change) < CLEAR_SPEED ? `Gần như ngày ${formatDayMonth(first.day)}` : `${change > 0 ? "Tăng" : "Giảm"} ${ratio.format(Math.abs(change))} km/h từ ${formatDayMonth(first.day)}`,
      line: speeds,
    });
  }
  if (pace) {
    rows.push({
      title: "Quãng đường mỗi phút trong trận",
      value: formatMetres(pace.average),
      note: pace.change === null ? `Tính ${pace.count} trận` : formatChange(pace.change, formatMetres),
      line: pace.line,
    });
  }
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 pt-2 font-semibold">Sức bền</h2>
      <Rows>
        {rows.map(({ title, value, note, line, minSpan }) => (
          <Row
            key={title}
            title={title}
            note={note}
            value={
              <span className="flex flex-col items-end gap-1">
                <span className="text-xl leading-6 text-foreground display">{value}</span>
                <Sparkline trend={line} minSpan={minSpan} className="text-accent" />
              </span>
            }
          />
        ))}
      </Rows>
    </section>
  );
}

function Lifts({ lifts, weights }: { lifts: LiftHistory[]; weights: readonly Weight[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 pt-2 font-semibold">Mức tạ từng bài</h2>
      <Rows>
        {lifts.length === 0 ? <Row title="Chưa có bài nào" /> : null}
        {lifts.map((lift) => (
          <Lift key={lift.exercise} lift={lift} weights={weights} />
        ))}
      </Rows>
    </section>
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
      <summary className="flex min-h-17 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <ExerciseThumb id={lift.exercise} className="h-12 w-12" />
        <span className="min-w-0 flex-1">
          <span className="block">{EXERCISES[lift.exercise].name}</span>
          <span className="block text-sm text-muted">{formatLog({ ...newest[0], sets: workingSets(newest[0].sets) })}</span>
        </span>
        <Sparkline trend={lift.trend} className="text-accent" />
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2 pb-4 text-sm">
        {lift.basis === "amount" ? null : (
          <p>
            {lift.basis === "max" ? "Ước tính nâng được tối đa một lần khoảng" : "Mức nặng nhất buổi gần nhất:"} {number.format(latest.value)} {unit}{when}
            {body === null ? "" : `, bằng ${ratio.format(latest.value / body)} lần cân nặng`}
            {change === 0 ? "" : `, ${change > 0 ? "tăng" : "giảm"} ${number.format(Math.abs(change))} kg từ ${formatDayMonth(first.day)}`}.
          </p>
        )}
        <Newest>
          {newest.map((log) => (
            <li key={log.day} className="flex items-baseline justify-between gap-3 py-2">
              <span className="shrink-0 text-muted">{formatDayShortVi(log.day)}</span>
              <span className="text-right font-medium tabular-nums">{formatLog(log)}</span>
            </li>
          ))}
        </Newest>
      </div>
    </details>
  );
}

/** The newest rows of a list, the others once asked for. */
function Newest({ children }: { children: ReactNode[] }) {
  const more = children.length - SHOWN;
  const list = "divide-y divide-border rounded-2xl bg-fill px-3";
  return (
    <>
      <ul className={list}>{children.slice(0, SHOWN)}</ul>
      {more > 0 ? (
        <details>
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-accent [&::-webkit-details-marker]:hidden">Xem thêm {more} buổi</summary>
          <ul className={list}>{children.slice(SHOWN)}</ul>
        </details>
      ) : null}
    </>
  );
}
