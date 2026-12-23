import type { ResultLine } from "@/lib/training/results";

/** What was lifted or run, compact enough for a day card. Spans, because day cards are links. */
export function ResultList({ lines }: { lines: readonly ResultLine[] }) {
  return (
    <span className="flex flex-col rounded-xl bg-background px-3 py-2 text-sm">
      {lines.map((line) => (
        <span key={line.label ?? line.value} className="flex items-baseline justify-between gap-3 py-0.5">
          {line.label ? <span className="min-w-0 truncate text-muted">{line.label}</span> : null}
          <span className="shrink-0 font-medium tabular-nums">{line.value}</span>
        </span>
      ))}
    </span>
  );
}
