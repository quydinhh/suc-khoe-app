import { SheetRow } from "@/components/sheet";
import { CYCLE_WEEKS, nextCycle, stageOf, type Cycle } from "@/lib/training/cycle";
import { cycleChanges } from "@/lib/training/cycle-changes";

/** Where the week stands in the five-week cycle. */
export function CycleProgress({ cycle }: { cycle: Cycle }) {
  return (
    <div className="mt-4 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm! font-semibold">
          Chu kỳ {cycle.number}: {stageOf(cycle).name}
        </h2>
        <span className="shrink-0 text-muted">
          Tuần {cycle.week}/{CYCLE_WEEKS}
        </span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: CYCLE_WEEKS }, (_, index) => (
          <span key={index} className={`h-1 flex-1 rounded-full ${index < cycle.week ? "bg-accent" : "bg-border"}`} />
        ))}
      </div>
      {cycle.light ? <p className="mt-2.5">Tuần nhẹ: giữ mức tạ, bớt một nửa số hiệp, chạy nửa bài.</p> : null}
    </div>
  );
}

/** What the next cycle changes, behind a row. */
export function NextCycleRow({ cycle }: { cycle: Cycle }) {
  const next = nextCycle(cycle);
  return (
    <SheetRow title="Chu kỳ sau đổi gì" sheet={`Chu kỳ ${next.number}: ${stageOf(next).name}`}>
      {cycle.light ? null : <p className="text-sm text-muted">{`Chu kỳ này tăng dần tới tuần ${CYCLE_WEEKS - 1}, tuần ${CYCLE_WEEKS} tập nhẹ.`}</p>}
      <ul className="divide-y divide-border">
        {cycleChanges(cycle, next).map(({ was, now }) => (
          <li key={was} className="py-2.5">
            <span className="block text-sm text-muted">{was}</span>
            <span className="block font-semibold">{now}</span>
          </li>
        ))}
      </ul>
    </SheetRow>
  );
}
