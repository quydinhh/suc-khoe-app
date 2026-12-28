import { OpButton } from "@/components/plan-controls";
import { formatDayMonth, WEEKDAYS_SHORT, weekdayIndex } from "@/lib/dates";
import type { DaysOff } from "@/lib/plan/days-off";
import { planOp } from "@/lib/plan/form";

const label = (day: string) => `${WEEKDAYS_SHORT[weekdayIndex(day)]} ${formatDayMonth(day)}`;

/** For a day that is off: go on with the days off, or open it again. Part of a form that names the day. */
export function DaysOffControls({ day, off }: { day: string; off: DaysOff }) {
  const isRow = off.until > day;
  return (
    <>
      {off.more.length > 0 ? (
        <div role="group" aria-label="Nghỉ luôn tới hết" className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Nghỉ luôn tới hết</p>
          <div className="grid grid-cols-4 gap-2">
            {off.more.map((next) => (
              <OpButton key={next} value={planOp.daysOff(next)} className="px-1!">
                {label(next)}
              </OpButton>
            ))}
          </div>
        </div>
      ) : null}
      <div className={`grid gap-2 ${isRow ? "grid-cols-2" : ""}`}>
        <OpButton value={planOp.flag("busy", false)}>Bỏ báo nghỉ</OpButton>
        {isRow ? <OpButton value={planOp.daysOn()}>Bỏ hết tới {label(off.until)}</OpButton> : null}
      </div>
    </>
  );
}
