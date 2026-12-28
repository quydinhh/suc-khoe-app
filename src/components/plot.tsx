import type { Chart, ChartPoint } from "@/lib/charts";

type PlotProps = Pick<Chart, "bars" | "slots" | "points" | "band" | "scale"> & {
  marks?: Chart["marks"];
  /** The point that stands out, usually the latest. */
  picked?: ChartPoint;
  className?: string;
};

/** The values of a chart in a box of any size, without words around it. Decorative: the numbers are always written next to it. */
export function Plot({ bars, slots, points, band, scale, marks = [], picked, className = "" }: PlotProps) {
  const x = (slot: number) => ((slot + 0.5) / slots) * 100;
  const y = (value: number) => ((scale.high - value) / (scale.high - scale.low)) * 100;
  return (
    <div aria-hidden="true" className={`relative ${className}`}>
      {band ? <div className="absolute inset-x-0 rounded-md bg-accent/13" style={{ top: `${y(band.high)}%`, height: `${y(band.low) - y(band.high)}%` }} /> : null}
      {marks.map(({ value }) => (
        <div key={value} className="absolute inset-x-0 h-px bg-border" style={{ top: `${y(value)}%` }} />
      ))}
      {bars ? (
        points.map((point) => (
          <div
            key={point.slot}
            className={`absolute bottom-0 rounded-t-[3px] ${point === picked ? "bg-accent" : "bg-accent/45"}`}
            style={{ left: `${x(point.slot - 0.34)}%`, width: `${68 / slots}%`, top: `${y(point.value)}%` }}
          />
        ))
      ) : (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <polyline
            points={points.map(({ slot, value }) => `${x(slot).toFixed(2)},${y(value).toFixed(2)}`).join(" ")}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {picked && !bars ? (
        <div
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
          style={{ left: `${x(picked.slot)}%`, top: `${y(picked.value)}%` }}
        />
      ) : null}
    </div>
  );
}
