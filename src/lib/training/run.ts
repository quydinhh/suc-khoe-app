import { formatNumberVi } from "@/lib/activity-form";
import type { AdviceLevel } from "./readiness";

/** The speeds a treadmill run switches between, fastest first. */
export const PACES = ["fast", "steady", "jog", "walk"] as const;
export type Pace = (typeof PACES)[number];

/** `feel` is how the owner can tell the speed is right without looking at any number. */
export const PACE_TEXT: Record<Pace, { name: string; feel: string }> = {
  fast: { name: "Chạy nhanh", feel: "Chỉ nói được vài từ" },
  steady: { name: "Chạy vừa", feel: "Nói được câu ngắn" },
  jog: { name: "Chạy nhẹ", feel: "Nói chuyện thoải mái" },
  walk: { name: "Đi bộ", feel: "Lấy lại hơi" },
};

/** What a speed is called in one kind of run. */
export function paceName(kind: RunKind, pace: Pace): string {
  return kind === "hill" && pace === "fast" ? "Chạy lên dốc" : PACE_TEXT[pace].name;
}

/** Treadmill speeds in km/h. */
export type Speeds = Record<Pace, number>;

/** `bursts` copies the rhythm of a match, `long` is the 4 × 4 minutes of Helgerud et al. 2001, `hill` builds the legs. */
export const RUN_KINDS = ["bursts", "long", "hill"] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const RUN_TEXT: Record<RunKind, { title: string; aim: string }> = {
  bursts: { title: "Biến tốc", aim: "Đổi tốc độ liên tục như trong trận." },
  long: { title: "Quãng 4 phút", aim: "Tăng sức bền để khỏe đến cuối trận." },
  hill: { title: "Chạy dốc", aim: "Khỏe chân, bứt tốc tốt hơn." },
};

type Part = { pace: Pace; seconds: number };
/** A stretch of the run whose parts repeat `rounds` times. The treadmill stays at one incline, in percent, throughout. */
export type Stage = { title: string; rounds: number; incline: number; parts: readonly Part[] };

export const SPEED_STEP = 0.5;
export const DEFAULT_FAST = 10.5;
const FAST_LIMITS = [8, 18] as const;
const WALK = 5.5;
/** Four minutes cannot be held at the speed of a 30-second burst. */
const LONG_SHARE = 0.9;
/** A climb lasts twice as long as a burst, so it is a little easier. */
const HILL_SHARE = 0.95;
/** Climbs start at the first incline and get no steeper than the second, in percent. */
const INCLINES = [6, 12] as const;
const INCLINE_STEP = 2;
/** Below this a climb is a walk, so the hill stays less steep until the owner is faster. */
const SLOWEST_CLIMB = 7;
/** Walking up at the usual speed would be no rest. */
const HILL_WALK = 4;

export const roundHalf = (value: number) => Math.round(value / SPEED_STEP) * SPEED_STEP;

const withinLimits = (burst: number) => Math.min(FAST_LIMITS[1], Math.max(FAST_LIMITS[0], burst));

/**
 * By the ACSM running equation an incline costs as much oxygen as running
 * 1 + 4.5 × grade times as fast on the flat: 1.27 times at 6%.
 */
function climbSpeed(burst: number, incline: number): number {
  return Math.max(6.5, roundHalf((withinLimits(burst) * HILL_SHARE) / (1 + 0.045 * incline)));
}

/** The incline of the hill run: steeper with every training cycle, as long as it can still be run. */
export function inclineFor(cycle: number, burst: number): number {
  const [mildest, steepest] = INCLINES;
  let incline = Math.min(steepest, mildest + (cycle - 1) * INCLINE_STEP);
  while (incline > mildest && climbSpeed(burst, incline) < SLOWEST_CLIMB) incline -= INCLINE_STEP;
  return incline;
}

/** Every speed of a run, from the speed of a 30-second burst. */
export function speedsFor(kind: RunKind, burst: number, incline: number): Speeds {
  const fast = withinLimits(burst);
  const flat: Speeds = {
    fast: roundHalf(kind === "long" ? fast * LONG_SHARE : fast),
    steady: roundHalf(fast * 0.78),
    jog: Math.max(6, roundHalf(fast * 0.65)),
    walk: WALK,
  };
  return kind === "hill" ? { ...flat, fast: climbSpeed(burst, incline), walk: HILL_WALK } : flat;
}

const WARM_UP: Stage = {
  title: "Khởi động",
  rounds: 1,
  incline: 0,
  parts: [
    { pace: "walk", seconds: 120 },
    { pace: "jog", seconds: 180 },
    { pace: "steady", seconds: 60 },
    { pace: "walk", seconds: 60 },
  ],
};
const COOL_DOWN: Stage = { title: "Thả lỏng", rounds: 1, incline: 0, parts: [{ pace: "walk", seconds: 180 }] };
const HALF_TIME: Stage = { ...COOL_DOWN, title: "Nghỉ giữa hiệp" };
const HALF: readonly Part[] = [
  { pace: "fast", seconds: 30 },
  { pace: "steady", seconds: 45 },
  { pace: "walk", seconds: 45 },
];

/** Walking comes first in every round, so the treadmill only tilts and levels out while walking. */
const CLIMB: readonly Part[] = [
  { pace: "walk", seconds: 60 },
  { pace: "fast", seconds: 60 },
];
const HILL_WARM_UP: Stage = {
  ...WARM_UP,
  parts: [
    { pace: "walk", seconds: 120 },
    { pace: "jog", seconds: 240 },
  ],
};

/** A run that is cut in half on a poor morning. */
export function isShortRun(level: AdviceLevel | null): boolean {
  return level === "reduced" || level === "recover";
}

/** How much of a run to do. */
export type RunSize = {
  /** About half of it. */
  short: boolean;
  /** Rounds added to each half. Two of them make one more long interval. */
  extra: number;
  /** Incline of the climbs in percent. */
  incline: number;
};

export function stagesFor(kind: RunKind, { short, extra, incline }: RunSize): Stage[] {
  if (kind === "long") {
    const parts: Part[] = [
      { pace: "fast", seconds: 240 },
      { pace: "jog", seconds: 180 },
    ];
    return [WARM_UP, { title: "Quãng dài", rounds: short ? 2 : 4 + Math.floor(extra / 2), incline: 0, parts }, COOL_DOWN];
  }
  const rounds = 6 + (short ? 0 : extra);
  const half = kind === "hill" ? { rounds, incline, parts: CLIMB } : { rounds, incline: 0, parts: HALF };
  return [
    kind === "hill" ? HILL_WARM_UP : WARM_UP,
    { title: "Hiệp 1", ...half },
    ...(short ? [] : [HALF_TIME, { title: "Hiệp 2", ...half }]),
    COOL_DOWN,
  ];
}

export type Segment = Part & {
  stage: string;
  round: number;
  rounds: number;
  incline: number;
  /** Seconds from the start of the run. */
  startsAt: number;
};

/** The stages laid out one speed after the other. */
export function timeline(stages: readonly Stage[]): Segment[] {
  const segments: Segment[] = [];
  let startsAt = 0;
  for (const { title, rounds, incline, parts } of stages) {
    for (let round = 1; round <= rounds; round++) {
      for (const part of parts) {
        segments.push({ ...part, stage: title, round, rounds, incline, startsAt });
        startsAt += part.seconds;
      }
    }
  }
  return segments;
}

export function totalSeconds(segments: readonly Segment[]): number {
  const last = segments.at(-1);
  return last ? last.startsAt + last.seconds : 0;
}

/** Which segment is running after `elapsed` seconds, or null once the run is over. */
export function locate(segments: readonly Segment[], elapsed: number): { index: number; left: number } | null {
  const index = segments.findIndex((segment) => elapsed < segment.startsAt + segment.seconds);
  if (index === -1) return null;
  const segment = segments[index];
  return { index, left: segment.startsAt + segment.seconds - Math.max(0, elapsed) };
}

export function formatSpeed(speed: number): string {
  return formatNumberVi(speed);
}

/** "30 giây", "4 phút". */
export function formatLength(seconds: number): string {
  return seconds % 60 === 0 ? `${seconds / 60} phút` : `${seconds} giây`;
}

/** "4:05" */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
