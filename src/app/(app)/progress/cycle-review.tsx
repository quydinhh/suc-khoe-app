import Link from "next/link";
import type { ReactNode } from "react";
import { ExerciseThumb } from "@/components/exercise";
import { Remarks } from "@/components/remarks";
import { Fold, Rows } from "@/components/rows";
import { formatDayMonth, formatDurationVi } from "@/lib/dates";
import type { Average, CycleReview, LiftChange } from "@/lib/training/cycle-review";
import { EXERCISES } from "@/lib/training/exercises";
import { LOADS } from "@/lib/training/loads";
import { formatKg } from "@/lib/training/progression";

/** Lifts listed before it becomes a table of everything. */
const SHOWN = 3;
/** In km/h. The watch works out treadmill speed from the arms, so less than this may be its own error. */
const CLEAR_SPEED = 1;

const decimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const formatMetres = (metres: number) => `${Math.round(metres)} m`;
const formatNight = (minutes: number) => formatDurationVi(Math.round(minutes));
const formatSpeed = (speed: number) => `${decimal.format(speed)} km/h`;

/** The last finished cycle on the progress screen: open in the light week, one line after it. */
export function CycleReviewFold({ review, open }: { review: CycleReview; open: boolean }) {
  return (
    <Rows>
      <Fold open={open} title={<h2 className="font-semibold">Tổng kết chu kỳ {review.cycle.number}</h2>} note={<Dates review={review} />}>
        <CycleResult review={review} />
      </Fold>
    </Rows>
  );
}

export function Dates({ review: { from, to } }: { review: CycleReview }) {
  return (
    <>
      {formatDayMonth(from)} – {formatDayMonth(to)}
    </>
  );
}

export function CycleResult({ review }: { review: CycleReview }) {
  const { cycle, sessions, focus } = review;
  return (
    <div className="flex flex-col gap-3.5">
      {focus ? <CycleFocus text={focus} /> : null}
      <CycleNumbers review={review}>{sessions.planned > 0 ? <Stat label="Đã tập" value={`${sessions.done}/${sessions.planned} buổi`} note={null} /> : null}</CycleNumbers>
      {liftLists(review).map(({ title, lifts }) => (
        <div key={title}>
          <h3 className="font-semibold">{title}</h3>
          <LiftList lifts={lifts} />
        </div>
      ))}
      {cycle.number > 1 ? (
        <Link href={cycleHref(cycle.number - 1)} className="flex min-h-11 items-center text-sm font-semibold text-accent">
          Xem chu kỳ {cycle.number - 1}
        </Link>
      ) : null}
    </div>
  );
}

export const cycleHref = (number: number) => `/progress/cycle?n=${number}`;

export function CycleFocus({ text }: { text: string }) {
  return <Remarks remarks={[{ tone: "act", text }]} />;
}

/** The numbers of a cycle next to the one before. `children` come first. */
export function CycleNumbers({ review: { topSpeed, matchPace, sleep }, children }: { review: CycleReview; children?: ReactNode }) {
  const rows = [
    topSpeed && { label: "Tốc độ nhanh nhất khi chạy mô phỏng", value: formatSpeed(topSpeed.value), note: against(topSpeed.change !== null && Math.abs(topSpeed.change) < CLEAR_SPEED ? 0 : topSpeed.change, formatSpeed) },
    matchPace && averageRow("Quãng đường mỗi phút trong trận", matchPace, formatMetres),
    sleep && averageRow("Giấc ngủ đêm", sleep, formatNight),
  ].filter((row) => row !== null);
  if (!children && rows.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
      {children}
      {rows.map((row) => (
        <Stat key={row.label} {...row} />
      ))}
    </dl>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string | null }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-2xl leading-7 display">{value}</dd>
      {note ? <dd className="text-xs text-muted">{note}</dd> : null}
    </div>
  );
}

/** The lifts worth naming, under a title each. */
export function liftLists({ lifts }: CycleReview) {
  return [
    { title: "Mức tạ tăng nhiều nhất", lifts: lifts.gained.slice(0, SHOWN) },
    { title: "Chưa tăng", lifts: lifts.stuck.slice(0, SHOWN) },
  ].filter((list) => list.lifts.length > 0);
}

const averageRow = (label: string, { value, change }: Average, format: (value: number) => string) => ({ label, value: format(value), note: against(change, format) });

function against(change: number | null, format: (value: number) => string): string | null {
  if (change === null) return null;
  return change === 0 ? "Gần như chu kỳ trước" : `${change > 0 ? "Tăng" : "Giảm"} ${format(Math.abs(change))} so với chu kỳ trước`;
}

export function LiftList({ lifts }: { lifts: readonly LiftChange[] }) {
  return (
    <ul className="divide-y divide-border">
      {lifts.map((lift) => (
        <li key={lift.exercise} className="flex items-center gap-3 py-2.5">
          <ExerciseThumb id={lift.exercise} className="h-12 w-12" />
          <span className="min-w-0">
            <span className="block font-medium">{EXERCISES[lift.exercise].name}</span>
            <span className="block text-sm text-muted">{formatChange(lift)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "60 → 70 kg", or "60 kg, 6 → 8 lần" while the weight stayed. */
function formatChange({ exercise, from, to }: LiftChange): string {
  const load = LOADS[exercise];
  if (from.kg !== to.kg) return `${decimal.format(from.kg)} → ${formatKg(to.kg, load)}`;
  return from.reps === to.reps ? `${formatKg(to.kg, load)} × ${to.reps} lần` : `${formatKg(to.kg, load)}, ${from.reps} → ${to.reps} lần`;
}
