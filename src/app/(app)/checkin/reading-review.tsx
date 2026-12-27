import type { ReactNode } from "react";
import { PhotoButton } from "@/components/photo-button";
import { Card } from "@/components/ui";
import type { CheckinField, FilledMetric } from "@/lib/checkin-form";
import { formatDayVi } from "@/lib/dates";
import type { WatchKey } from "@/lib/watch/parse";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";

/** Which inputs a screenshot filled in, and whether the number needs a second look. */
export type Marks = { [K in WatchKey]?: "read" | "review" };

/** Everything that is about to be saved on one screen, to compare with the pictures. Tapping a number corrects it. */
export function ReadingReview({
  day,
  maxDay,
  summary,
  metrics,
  marks,
  onRead,
  onEdit,
  children,
}: {
  day: string;
  maxDay: string;
  summary: readonly string[];
  metrics: readonly FilledMetric[];
  marks: Marks;
  onRead: (readings: ScreenshotReadings) => void;
  onEdit: (field: CheckinField) => void;
  /** The button that saves. */
  children: ReactNode;
}) {
  const isUnsure = ({ key }: FilledMetric) => marks[key] === "review";
  const sorted = [...metrics.filter(isUnsure), ...metrics.filter((metric) => !isUnsure(metric))];
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">{formatDayVi(day)}</h2>
        <div role="status" className="text-sm text-muted">
          {summary.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-1.5">
        {sorted.map((metric) => (
          <li key={metric.key}>
            <button
              type="button"
              onClick={() => onEdit(metric.field)}
              className={`flex h-full min-h-13 w-full flex-col rounded-xl border bg-background px-2 py-1.5 text-left active:opacity-80 ${isUnsure(metric) ? "border-intense ring-1 ring-intense" : "border-transparent"}`}
            >
              <span className="text-xs text-muted">{metric.label}</span>
              {/* What was saved before steps back behind what was just read. */}
              <span className={`text-[0.9375rem] font-semibold tabular-nums ${marks[metric.key] ? "" : "text-muted"}`}>{metric.value}</span>
            </button>
          </li>
        ))}
      </ul>
      {children}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onEdit("sleepHours")} className="h-11 rounded-xl border border-border bg-background text-sm font-medium active:opacity-80">
          Sửa số
        </button>
        <PhotoButton maxDay={maxDay} label="Chọn ảnh khác" look="quiet" onRead={onRead} />
      </div>
    </Card>
  );
}
