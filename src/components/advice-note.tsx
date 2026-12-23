import type { Advice, AdviceLevel } from "@/lib/training/readiness";

const COLOR: Record<AdviceLevel, string> = {
  full: "border-easy/30 bg-easy/10",
  steady: "border-easy/30 bg-easy/10",
  reduced: "border-intense/30 bg-intense/10",
  recover: "border-intense/40 bg-intense/15",
};

/** How hard to go today, judged from this morning's numbers. */
export function AdviceNote({ advice }: { advice: Advice }) {
  return (
    <section aria-label="Gợi ý mức tập hôm nay" className={`rounded-2xl border px-4 py-3 text-sm ${COLOR[advice.level]}`}>
      <p className="font-semibold">{advice.title}</p>
      <p>{advice.text}</p>
      {advice.warning ? <p className="mt-1">{advice.warning}</p> : null}
      <p className="mt-1 text-xs text-muted">{advice.reason}</p>
    </section>
  );
}
