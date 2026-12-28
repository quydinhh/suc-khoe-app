import Link from "next/link";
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

export function CycleResult({ review: { cycle, sessions, lifts, topSpeed, matchPace, sleep, focus } }: { review: CycleReview }) {
  const rows = [
    sessions.planned > 0 && { label: "Đã tập", value: `${sessions.done}/${sessions.planned} buổi`, note: null },
    topSpeed && { label: "Tốc độ nhanh nhất khi chạy mô phỏng", value: formatSpeed(topSpeed.value), note: against(topSpeed.change !== null && Math.abs(topSpeed.change) < CLEAR_SPEED ? 0 : topSpeed.change, formatSpeed) },
    matchPace && averageRow("Quãng đường mỗi phút trong trận", matchPace, formatMetres),
    sleep && averageRow("Giấc ngủ đêm", sleep, formatNight),
  ].filter((row) => row !== null && row !== false);
  return (
    <div className="flex flex-col gap-3.5">
      {focus ? <Remarks remarks={[{ tone: "act", text: focus }]} /> : null}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        {rows.map(({ label, value, note }) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-2xl leading-7 display">{value}</dd>
            {note ? <dd className="text-xs text-muted">{note}</dd> : null}
          </div>
        ))}
      </dl>
      <LiftList title="Mức tạ tăng nhiều nhất" lifts={lifts.gained.slice(0, SHOWN)} />
      <LiftList title="Chưa tăng" lifts={lifts.stuck.slice(0, SHOWN)} />
      {cycle.number > 1 ? (
        <Link href={`/progress/cycle?n=${cycle.number - 1}`} className="flex min-h-11 items-center text-sm font-semibold text-accent">
          Xem chu kỳ {cycle.number - 1}
        </Link>
      ) : null}
    </div>
  );
}

const averageRow = (label: string, { value, change }: Average, format: (value: number) => string) => ({ label, value: format(value), note: against(change, format) });

function against(change: number | null, format: (value: number) => string): string | null {
  if (change === null) return null;
  return change === 0 ? "Gần như chu kỳ trước" : `${change > 0 ? "Tăng" : "Giảm"} ${format(Math.abs(change))} so với chu kỳ trước`;
}

function LiftList({ title, lifts }: { title: string; lifts: readonly LiftChange[] }) {
  if (lifts.length === 0) return null;
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul className="divide-y divide-border">
        {lifts.map((lift) => (
          <li key={lift.exercise} className="flex items-center gap-3 py-2">
            <ExerciseThumb id={lift.exercise} className="h-10 w-10" />
            <span className="min-w-0">
              <span className="block">{EXERCISES[lift.exercise].name}</span>
              <span className="block text-sm text-muted">{formatChange(lift)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "60 → 70 kg", or "60 kg, 6 → 8 lần" while the weight stayed. */
function formatChange({ exercise, from, to }: LiftChange): string {
  const load = LOADS[exercise];
  if (from.kg !== to.kg) return `${decimal.format(from.kg)} → ${formatKg(to.kg, load)}`;
  return from.reps === to.reps ? `${formatKg(to.kg, load)} × ${to.reps} lần` : `${formatKg(to.kg, load)}, ${from.reps} → ${to.reps} lần`;
}
