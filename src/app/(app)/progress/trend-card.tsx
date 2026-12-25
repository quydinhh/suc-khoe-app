"use client";

import { useState } from "react";
import { Sparkline } from "@/components/sparkline";
import { Card } from "@/components/ui";
import type { Point } from "@/lib/trends";

export type TrendRow = { label: string; value: string; note: string | null; line: Point[]; minSpan?: number };
export type TrendRange = { label: string; rows: TrendRow[]; note: string | null };

export function TrendRows({ rows }: { rows: readonly TrendRow[] }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map(({ label, value, note, line, minSpan }) => (
        <div key={label} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
            {note ? <dd className="text-xs text-muted">{note}</dd> : null}
          </div>
          <Sparkline trend={line} minSpan={minSpan} wide className="text-accent" />
        </div>
      ))}
    </dl>
  );
}

/** Averages and directions over a choice of ranges. */
export function TrendCard({ ranges }: { ranges: readonly TrendRange[] }) {
  const [shown, setShown] = useState(ranges[0].label);
  const range = ranges.find(({ label }) => label === shown) ?? ranges[0];
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">Xu hướng</h2>
      <div role="group" aria-label="Khoảng thời gian" className="grid grid-cols-2 gap-2">
        {ranges.map(({ label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={label === range.label}
            onClick={() => setShown(label)}
            className={`min-h-11 rounded-xl border px-3 text-sm font-medium ${
              label === range.label ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <TrendRows rows={range.rows} />
      {range.note ? <p className="text-xs text-muted">{range.note}</p> : null}
    </Card>
  );
}
