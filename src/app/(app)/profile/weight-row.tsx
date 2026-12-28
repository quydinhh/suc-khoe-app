import type { ReactNode } from "react";
import { DeleteButton } from "@/components/delete-button";
import { Fold, Rows } from "@/components/rows";
import { SheetRow } from "@/components/sheet";
import { Sparkline } from "@/components/sparkline";
import { FASTEST_LOSS, weightTrend, type Weight, type WeightTrend } from "@/lib/body";
import { formatDayMonth, formatDayVi } from "@/lib/dates";
import { formatWeight } from "@/lib/profile-form";
import { deleteWeightAction } from "./actions";
import { WeightForm } from "./weight-form";

const SHOWN = 8;

const trendText = ({ change, days }: WeightTrend) => `${change === 0 ? "Gần như giữ nguyên" : `${change > 0 ? "Tăng" : "Giảm"} ${formatWeight(Math.abs(change))}`} trong ${days} ngày`;

/** The latest body weight. Opens to weighing in and the times before. `weights` are oldest first. */
export function WeightRow({ today, weights, icon }: { today: string; weights: readonly Weight[]; icon?: ReactNode }) {
  const last = weights.at(-1);
  const trend = weightTrend(weights);
  const tooFast = last && trend?.tooFast;
  return (
    <SheetRow
      sheet="Cân nặng"
      icon={icon}
      title="Cân nặng"
      note={tooFast ? <span className="text-warn">{trendText(trend)}, hơi nhanh</span> : trend ? trendText(trend) : last ? `Cân ${formatDayMonth(last.day)}` : null}
      value={last ? formatWeight(last.kg) : "Chưa cân"}
    >
      {last ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[2.75rem] leading-12 display">{formatWeight(last.kg)}</p>
            <p className="text-sm text-muted">{trend ? `${trendText(trend)}.` : `Cân ${formatDayMonth(last.day)}.`}</p>
          </div>
          <Sparkline trend={weights.map(({ day, kg }) => ({ day, value: kg }))} minSpan={0.05} wide className="text-accent" />
        </div>
      ) : null}
      {tooFast ? <p className="rounded-2xl bg-warn/12 px-3.5 py-2.5 text-sm">Giảm nhanh dễ mất cơ. Mỗi tuần không nên quá {formatWeight(last.kg * FASTEST_LOSS)}.</p> : null}
      <WeightForm day={today} last={last} />
      {weights.length > 0 ? (
        <Rows>
          {[...weights]
            .reverse()
            .slice(0, SHOWN)
            .map(({ day, kg }) => (
              <Fold key={day} title={formatDayVi(day)} value={formatWeight(kg)}>
                <DeleteButton action={deleteWeightAction} name="day" value={day}>
                  Xóa lần cân này
                </DeleteButton>
              </Fold>
            ))}
        </Rows>
      ) : null}
    </SheetRow>
  );
}
