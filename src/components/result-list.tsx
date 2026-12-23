import type { ResultLine } from "@/lib/training/results";

/** What was lifted or run, compact enough for a day card. Spans, because day cards are links. */
export function ResultList({ lines }: { lines: readonly ResultLine[] }) {
  return (
    <span className="flex flex-col rounded-xl bg-background px-3 py-2 text-sm">
      {lines.map((line) => (
        // A long list of sets drops below the name and wraps there.
        <span key={line.label ?? line.value} className="flex flex-wrap items-baseline justify-between gap-x-3 py-0.5">
          {line.label ? <span className="text-muted">{line.label}</span> : null}
          <span className="min-w-0 font-medium tabular-nums">{line.value}</span>
        </span>
      ))}
    </span>
  );
}
