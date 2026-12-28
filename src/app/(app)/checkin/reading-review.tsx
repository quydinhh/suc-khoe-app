import type { FilledMetric } from "@/lib/checkin-form";
import type { WatchKey } from "@/lib/watch/parse";

/** Which inputs a screenshot filled in, and whether the number needs a second look. */
export type Marks = { [K in WatchKey]?: "read" | "review" };

/** Everything that is about to be saved on one screen, to compare with the pictures. Tapping a number corrects it. */
export function ReadingReview({ metrics, marks, onPick }: { metrics: readonly FilledMetric[]; marks: Marks; onPick: (key: FilledMetric["key"]) => void }) {
  const isUnsure = ({ key }: FilledMetric) => marks[key] === "review";
  const sorted = [...metrics.filter(isUnsure), ...metrics.filter((metric) => !isUnsure(metric))];
  return (
    <ul className="grid grid-cols-3 gap-2">
      {sorted.map((metric) => (
        <li key={metric.key}>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onPick(metric.key)}
            className={`flex h-full min-h-17.5 w-full flex-col justify-center rounded-2xl bg-surface py-2 pr-1.5 pl-3 text-left ring-inset active:opacity-80 short:min-h-14.5 short:py-1 ${isUnsure(metric) ? "ring-[2.5px] ring-action" : ""}`}
          >
            <span className="text-xs text-muted">{metric.label}</span>
            {/* What was saved before steps back behind what was just read. */}
            <span className={`text-[1.75rem] leading-7.5 whitespace-nowrap display short:text-2xl short:leading-6 ${marks[metric.key] ? "" : "text-muted"}`}>
              {metric.value}
              {metric.unit ? <span className="font-sans text-xs font-semibold text-muted"> {metric.unit}</span> : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
