import { createStoredState } from "./stored-state";
import { PACES, RUN_KINDS, SPEED_STEP, stagesFor, timeline, totalSeconds, type Pace, type RunKind, type RunSize, type Speeds } from "./training/run";

/** A treadmill run in progress. Times are epoch milliseconds. */
export type LiveRun = {
  day: string;
  kind: RunKind;
  size: RunSize;
  speeds: Speeds;
  /** When the run would have started without any pause or skip. */
  startedAt: number;
  pausedAt: number | null;
};

const SPEED_LIMITS = [1, 25] as const;
/** A run left behind this long after its end is not picked up again. */
const FORGET_SECONDS = 2 * 3600;

function parseRun(value: unknown): LiveRun | null {
  const run = value as LiveRun | null;
  const valid =
    typeof run?.day === "string" &&
    RUN_KINDS.includes(run.kind) &&
    typeof run.size?.short === "boolean" &&
    Number.isInteger(run.size.extra) &&
    Number.isFinite(run.size.incline) &&
    PACES.every((pace) => Number.isFinite(run.speeds?.[pace])) &&
    Number.isFinite(run.startedAt) &&
    (run.pausedAt === null || Number.isFinite(run.pausedAt));
  if (!valid) return null;
  const end = totalSeconds(timeline(stagesFor(run.kind, run.size)));
  return (Date.now() - run.startedAt) / 1000 > end + FORGET_SECONDS ? null : run;
}

const run = createStoredState("live-run", parseRun);
const voice = createStoredState<boolean>("run-voice", (stored) => (typeof stored === "boolean" ? stored : null));

export const useLiveRun = run.use;
/** Whether changes of speed are read out loud. On until turned off. */
export const useVoice = () => voice.use() ?? true;
export const setVoice = (on: boolean) => voice.set(on);

export function elapsedSeconds({ startedAt, pausedAt }: LiveRun, now: number): number {
  return ((pausedAt ?? now) - startedAt) / 1000;
}

export function startRun(plan: Pick<LiveRun, "day" | "kind" | "size" | "speeds">): void {
  run.set({ ...plan, startedAt: Date.now(), pausedAt: null });
}

function change(update: (current: LiveRun) => Partial<LiveRun>): void {
  const current = run.get();
  if (current) run.set({ ...current, ...update(current) });
}

export function pauseRun(): void {
  change(({ pausedAt }) => ({ pausedAt: pausedAt ?? Date.now() }));
}

export function resumeRun(): void {
  change(({ startedAt, pausedAt }) => (pausedAt === null ? {} : { startedAt: startedAt + Date.now() - pausedAt, pausedAt: null }));
}

/** Jumps to a point of the run, in seconds from its start. */
export function seekRun(seconds: number): void {
  change(({ pausedAt }) => ({ startedAt: (pausedAt ?? Date.now()) - seconds * 1000 }));
}

/** Moves one speed up or down a step, for the rest of the run. */
export function adjustSpeed(pace: Pace, direction: 1 | -1): void {
  change(({ speeds }) => ({
    speeds: { ...speeds, [pace]: Math.min(SPEED_LIMITS[1], Math.max(SPEED_LIMITS[0], speeds[pace] + direction * SPEED_STEP)) },
  }));
}

export function stopRun(): void {
  run.set(null);
}
