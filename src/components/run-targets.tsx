import type { RunPlan } from "@/lib/training/conditioning";

/** The numbers to set on the treadmill or to keep the heart rate at. */
export function RunTargets({ plan }: { plan: RunPlan }) {
  if (plan.targets.length === 0) return null;
  return (
    <dl className="divide-y divide-border rounded-xl bg-background px-3 text-sm">
      {plan.targets.map((target) => (
        <div key={target.label} className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-muted">{target.label}</dt>
          <dd className="shrink-0 font-semibold">{target.value}</dd>
        </div>
      ))}
    </dl>
  );
}
