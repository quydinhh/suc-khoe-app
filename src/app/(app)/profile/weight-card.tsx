import { DeleteButton } from "@/components/delete-button";
import { Chevron } from "@/components/exercise";
import { Sparkline } from "@/components/sparkline";
import { Card } from "@/components/ui";
import { FASTEST_LOSS, weightTrend, type Weight } from "@/lib/body";
import { formatDayMonth, formatDayShortVi } from "@/lib/dates";
import { formatWeight } from "@/lib/profile-form";
import { deleteWeightAction } from "./actions";
import { WeightForm } from "./weight-form";

const SHOWN = 8;

/** Body weight over time. `weights` are oldest first. */
export function WeightCard({ today, weights }: { today: string; weights: readonly Weight[] }) {
  const last = weights.at(-1);
  const trend = weightTrend(weights);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Cân nặng</h2>
        {last ? <span className="text-sm text-muted">Cân {formatDayMonth(last.day)}</span> : null}
      </div>
      {last ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-2xl font-bold">{formatWeight(last.kg)}</p>
            {trend ? (
              <p className="text-sm text-muted">
                {trend.change === 0 ? "Gần như giữ nguyên" : `${trend.change > 0 ? "Tăng" : "Giảm"} ${formatWeight(Math.abs(trend.change))}`} trong {trend.days} ngày.
              </p>
            ) : null}
          </div>
          <Sparkline trend={weights.map(({ day, kg }) => ({ day, value: kg }))} minSpan={0.05} className="text-accent" />
        </div>
      ) : null}
      {last && trend?.tooFast ? (
        <p className="rounded-xl border border-intense bg-intense/10 px-3 py-2 text-sm">Giảm nhanh dễ mất cơ. Mỗi tuần không nên quá {formatWeight(last.kg * FASTEST_LOSS)}.</p>
      ) : null}
      <WeightForm day={today} last={last} />
      {weights.length > 0 ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
            Các lần cân
            <Chevron className="group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-border rounded-xl bg-background px-3 text-sm">
            {[...weights]
              .reverse()
              .slice(0, SHOWN)
              .map(({ day, kg }) => (
                <li key={day}>
                  <details>
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="text-muted">{formatDayShortVi(day)}</span>
                      <span className="font-medium tabular-nums">{formatWeight(kg)}</span>
                    </summary>
                    <div className="pb-3">
                      <DeleteButton action={deleteWeightAction} name="day" value={day}>
                        Xóa lần cân này
                      </DeleteButton>
                    </div>
                  </details>
                </li>
              ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}
