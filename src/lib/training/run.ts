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

/** Treadmill speeds in km/h. */
export type Speeds = Record<Pace, number>;

/** `bursts` copies the rhythm of a match, `long` is the 4 × 4 minutes of Helgerud et al. 2001. */
export const RUN_KINDS = ["bursts", "long"] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const RUN_TITLE: Record<RunKind, string> = { bursts: "Biến tốc", long: "Quãng 4 phút" };

type Part = { pace: Pace; seconds: number };
/** A stretch of the run whose parts repeat `rounds` times. */
export type Stage = { title: string; rounds: number; parts: readonly Part[] };

export const SPEED_STEP = 0.5;
export const DEFAULT_FAST = 10.5;
const FAST_LIMITS = [8, 18] as const;
const WALK = 5.5;
/** Four minutes cannot be held at the speed of a 30-second burst. */
const LONG_SHARE = 0.9;

export const roundHalf = (value: number) => Math.round(value / SPEED_STEP) * SPEED_STEP;

/** Every speed of a run, from the speed of a 30-second burst. */
export function speedsFor(kind: RunKind, burst: number): Speeds {
  const fast = Math.min(FAST_LIMITS[1], Math.max(FAST_LIMITS[0], burst));
  return {
    fast: roundHalf(kind === "long" ? fast * LONG_SHARE : fast),
    steady: roundHalf(fast * 0.78),
    jog: Math.max(6, roundHalf(fast * 0.65)),
    walk: WALK,
  };
}

const WARM_UP: Stage = {
  title: "Khởi động",
  rounds: 1,
  parts: [
    { pace: "walk", seconds: 120 },
    { pace: "jog", seconds: 180 },
    { pace: "steady", seconds: 60 },
    { pace: "walk", seconds: 60 },
  ],
};
const COOL_DOWN: Stage = { title: "Thả lỏng", rounds: 1, parts: [{ pace: "walk", seconds: 180 }] };
const HALF: readonly Part[] = [
  { pace: "fast", seconds: 30 },
  { pace: "steady", seconds: 45 },
  { pace: "walk", seconds: 45 },
];

/** A run that is cut in half on a poor morning. */
export function isShortRun(level: AdviceLevel | null): boolean {
  return level === "reduced" || level === "recover";
}

export function stagesFor(kind: RunKind, short: boolean): Stage[] {
  if (kind === "long") {
    const parts: Part[] = [
      { pace: "fast", seconds: 240 },
      { pace: "jog", seconds: 180 },
    ];
    return [WARM_UP, { title: "Quãng dài", rounds: short ? 2 : 4, parts }, COOL_DOWN];
  }
  if (short) return [WARM_UP, { title: "Hiệp 1", rounds: 6, parts: HALF }, COOL_DOWN];
  return [
    WARM_UP,
    { title: "Hiệp 1", rounds: 6, parts: HALF },
    { title: "Nghỉ giữa hiệp", rounds: 1, parts: [{ pace: "walk", seconds: 180 }] },
    { title: "Hiệp 2", rounds: 6, parts: HALF },
    COOL_DOWN,
  ];
}

export type Segment = Part & {
  stage: string;
  round: number;
  rounds: number;
  /** Seconds from the start of the run. */
  startsAt: number;
};

/** The stages laid out one speed after the other. */
export function timeline(stages: readonly Stage[]): Segment[] {
  const segments: Segment[] = [];
  let startsAt = 0;
  for (const { title, rounds, parts } of stages) {
    for (let round = 1; round <= rounds; round++) {
      for (const part of parts) {
        segments.push({ ...part, stage: title, round, rounds, startsAt });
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
