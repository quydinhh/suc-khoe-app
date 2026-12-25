import { daysBetween } from "@/lib/dates";

const HEIGHT = 28;
const PAD = 4;

/** A small trend line, oldest first, with room for the days in between. Decorative: the numbers are always listed next to it. */
export function Sparkline({
  trend,
  minSpan = 0.15,
  wide = false,
  className = "",
}: {
  trend: readonly { day: string; value: number }[];
  /** The full height stands for at least this share of the highest value, so one more kilogram does not look like twenty. */
  minSpan?: number;
  /** For many points. */
  wide?: boolean;
  className?: string;
}) {
  if (trend.length < 2) return null;
  const width = wide ? 120 : 72;
  const values = trend.map(({ value }) => value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(high - low, high * minSpan) || 1;
  const first = trend[0].day;
  const days = daysBetween(first, trend[trend.length - 1].day);
  const points = trend.map(({ day, value }) => ({
    x: PAD + (daysBetween(first, day) / days) * (width - 2 * PAD),
    // What little there is to see of a small change runs through the middle.
    y: HEIGHT / 2 - ((value - (low + high) / 2) / span) * (HEIGHT - 2 * PAD),
  }));
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${HEIGHT}`} className={`h-7 shrink-0 ${wide ? "w-30" : "w-18"} ${className}`} aria-hidden="true">
      <polyline
        points={points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="3" fill="currentColor" />
    </svg>
  );
}
