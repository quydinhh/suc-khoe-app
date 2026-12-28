import type { Simulation } from "@/lib/training/conditioning";
import {
  formatSpeed,
  paceName,
  PACES,
  PACE_TEXT,
  RUN_TEXT,
  speedsFor,
  stagesFor,
  timeline,
  totalSeconds,
  type Pace,
  type RunKind,
  type RunSize,
  type Segment,
  type Speeds,
} from "@/lib/training/run";

/** One color, stronger the faster it is. */
const SHADE: Record<Pace, string> = {
  fast: "bg-action",
  steady: "bg-action opacity-70",
  jog: "bg-action opacity-45",
  walk: "bg-action opacity-25",
};

export function PaceDot({ pace }: { pace: Pace }) {
  return <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${SHADE[pace]}`} aria-hidden="true" />;
}

/** The whole run as bars: width is time, height is speed. With `current`, how far it has come. Decorative: the speeds are always in words nearby. */
export function RunProfile({ segments, speeds, current, className = "h-18" }: { segments: readonly Segment[]; speeds: Speeds; current?: number; className?: string }) {
  const top = Math.max(...segments.map(({ pace }) => speeds[pace]));
  const shade = (index: number, pace: Pace) => {
    if (current === undefined) return SHADE[pace];
    return index < current ? "bg-accent opacity-55" : index === current ? "bg-action" : "bg-action opacity-30";
  };
  return (
    <div className={`flex items-end gap-px ${className}`} aria-hidden="true">
      {segments.map(({ pace, seconds, startsAt }, index) => (
        <span
          key={startsAt}
          className={`min-w-0 rounded-t-xs ${shade(index, pace)}`}
          style={{ flexGrow: seconds, flexBasis: 0, height: `${(speeds[pace] / top) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** What to set on the treadmill, fastest first. */
export function SpeedTable({ kind, segments, speeds, incline }: { kind: RunKind; segments: readonly Segment[]; speeds: Speeds; incline: number }) {
  const paces = PACES.filter((pace) => segments.some((segment) => segment.pace === pace));
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-4">
      {paces.map((pace) => (
        <Setting key={pace} name={paceName(kind, pace)} value={formatSpeed(speeds[pace])} unit="km/h" note={PACE_TEXT[pace].feel} />
      ))}
      {kind === "hill" ? <Setting name="Độ dốc" value={String(incline)} unit="%" note="Chỉnh lúc đang đi bộ" /> : null}
    </dl>
  );
}

function Setting({ name, value, unit, note }: { name: string; value: string; unit: string; note: string }) {
  return (
    <div className="flex flex-col">
      <dt className="order-2 text-sm font-semibold">{name}</dt>
      <dd className="order-1 text-[2rem] leading-8.5 display">
        {value} <span className="font-sans text-sm font-semibold text-muted">{unit}</span>
      </dd>
      <dd className="order-3 text-sm text-muted">{note}</dd>
    </div>
  );
}

export function minutesOf(kind: RunKind, size: RunSize): number {
  return Math.round(totalSeconds(timeline(stagesFor(kind, size))) / 60);
}

/** The run of the day at a glance. */
export function RunSummary({ simulation: { kind, burst, size } }: { simulation: Simulation }) {
  const speeds = speedsFor(kind, burst, size.incline);
  const segments = timeline(stagesFor(kind, size));
  return (
    <>
      <h2 className="font-semibold">
        {RUN_TEXT[kind].title}, {minutesOf(kind, size)} phút
      </h2>
      <RunProfile segments={segments} speeds={speeds} className="h-16" />
      <SpeedTable kind={kind} segments={segments} speeds={speeds} incline={size.incline} />
    </>
  );
}
