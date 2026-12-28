"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { Plot } from "@/components/plot";
import { Card } from "@/components/ui";
import type { Chart } from "@/lib/charts";

const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

/** A measure over a choice of ranges. A finger on it reads off any day. */
export function TrendChart({ title, charts }: { title: string; charts: readonly Chart[] }) {
  const [range, setRange] = useState(charts[0].label);
  const [slot, setSlot] = useState<number | null>(null);
  const chart = charts.find(({ label }) => label === range) ?? charts[0];
  const { points, marks, dates, note, stats } = chart;
  const last = points.length - 1;
  const at = slot === null ? last : points.findIndex((point) => point.slot === slot);
  const picked = points[at === -1 ? last : at];

  function pick(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const under = ((event.clientX - left) / width) * chart.slots - 0.5;
    setSlot(points.reduce((best, point) => (Math.abs(point.slot - under) < Math.abs(best.slot - under) ? point : best)).slot);
  }

  function step(event: KeyboardEvent) {
    const move = KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    setSlot(points[Math.min(last, Math.max(0, points.indexOf(picked) + move))].slot);
  }

  return (
    <Card className="flex flex-col gap-3">
      <div role="group" aria-label="Khoảng thời gian" className="grid grid-cols-2 gap-1 rounded-[14px] bg-fill p-1">
        {charts.map(({ label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={label === range}
            onClick={() => {
              setRange(label);
              setSlot(null);
            }}
            className={`min-h-11 rounded-[11px] text-sm font-semibold ${label === range ? "bg-selected shadow-sm" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {picked ? (
        <>
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted">{picked.when}</span>
            <span className="text-[1.75rem] leading-8 display">{picked.text}</span>
          </p>
          <div>
            <div className="flex gap-2">
              <div
                role="slider"
                tabIndex={0}
                aria-label={`${title} từng ngày`}
                aria-valuemin={0}
                aria-valuemax={last}
                aria-valuenow={points.indexOf(picked)}
                aria-valuetext={`${picked.when}: ${picked.text}`}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pick(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
                }}
                onKeyDown={step}
                className="min-w-0 flex-1 cursor-pointer touch-pan-y rounded-md outline-offset-4 select-none"
              >
                <Plot {...chart} picked={picked} className="h-37" />
              </div>
              <Marks {...chart} marks={marks} />
            </div>
            <p aria-hidden="true" className="mt-1.5 mr-10 flex justify-between text-xs text-muted">
              {dates.map((date) => (
                <span key={date}>{date}</span>
              ))}
              <span>Hôm nay</span>
            </p>
          </div>
        </>
      ) : null}
      <p className="text-sm text-muted">{note}</p>
      {stats.length > 0 ? (
        <dl className="grid grid-cols-3 gap-2 border-t border-border pt-3">
          {stats.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-2xl leading-7 display">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}

/** What the lines across stand for. */
function Marks({ marks, scale }: Pick<Chart, "marks" | "scale">) {
  return (
    <div aria-hidden="true" className="relative w-8 shrink-0 text-xs text-muted tabular-nums">
      {marks.map(({ value, text }) => (
        <span key={value} className="absolute left-0 -translate-y-1/2" style={{ top: `${((scale.high - value) / (scale.high - scale.low)) * 100}%` }}>
          {text}
        </span>
      ))}
    </div>
  );
}
