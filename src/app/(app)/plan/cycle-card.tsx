import Link from "next/link";
import { Chevron } from "@/components/exercise";
import { Card } from "@/components/ui";
import { CYCLE_WEEKS, nextCycle, stageOf, type Cycle } from "@/lib/training/cycle";
import { cycleChanges } from "@/lib/training/cycle-changes";

/** Where the week stands in the five-week cycle and what the next cycle changes. */
export function CycleCard({ cycle }: { cycle: Cycle }) {
  const next = nextCycle(cycle);
  return (
    <Card className="flex flex-col gap-3 pb-1!">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">
          Chu kỳ {cycle.number}: {stageOf(cycle).name}
        </h2>
        <span className="shrink-0 text-sm text-muted">
          Tuần {cycle.week}/{CYCLE_WEEKS}
        </span>
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: CYCLE_WEEKS }, (_, index) => (
          <span key={index} className={`h-1.5 flex-1 rounded-full ${index < cycle.week ? "bg-accent" : "bg-muted/25"}`} />
        ))}
      </div>
      <p className="text-sm text-muted">{cycle.light ? "Tuần nhẹ: giữ mức tạ, bớt một nửa số hiệp, chạy nửa bài." : `Tăng dần tới tuần ${CYCLE_WEEKS - 1}, tuần ${CYCLE_WEEKS} tập nhẹ.`}</p>
      {cycle.light ? (
        <Link href="/progress/training" className="flex min-h-11 items-center text-sm font-medium text-accent">
          Xem tổng kết chu kỳ {cycle.number}
        </Link>
      ) : null}

      <details className="group/next border-t border-border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
          Chu kỳ sau đổi gì
          <Chevron className="group-open/next:rotate-180" />
        </summary>
        <p className="font-semibold">
          Chu kỳ {next.number}: {stageOf(next).name}
        </p>
        <ul className="divide-y divide-border pb-2 text-sm">
          {cycleChanges(cycle, next).map(({ was, now }) => (
            <li key={was} className="py-2">
              <span className="block text-muted">{was}</span>
              <span className="block font-medium">{now}</span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}
