import { createStoredState } from "./stored-state";
import type { LiftLink } from "./training/lift-anchor";

/** The countdown between two sets. Times are epoch milliseconds. */
export type Rest = {
  /** What comes next: "Hiệp 2/3, Barbell Back Squat". */
  next: string;
  /** The lift it belongs to. Missing after the last one. */
  lift?: LiftLink;
  startedAt: number;
  /** Shortest useful rest is over. */
  readyAt: number;
  endsAt: number;
};

/** An ended rest stays on screen this long, counting up. */
const LINGER_MS = 3 * 60_000;

function parseRest(value: unknown): Rest | null {
  const rest = value as Rest | null;
  const valid = typeof rest?.next === "string" && [rest.startedAt, rest.readyAt, rest.endsAt].every(Number.isFinite);
  return valid && !isOver(rest, Date.now()) ? rest : null;
}

const state = createStoredState("rest-timer", parseRest);

export const useRest = state.use;

export function isOver({ endsAt }: Rest, now: number): boolean {
  return now > endsAt + LINGER_MS;
}

export function startRest(next: string, [shortest, longest]: readonly [number, number], lift?: LiftLink): void {
  const startedAt = Date.now();
  state.set({ next, lift, startedAt, readyAt: startedAt + shortest * 1000, endsAt: startedAt + longest * 1000 });
}

export function extendRest(seconds: number): void {
  const rest = state.get();
  if (!rest) return;
  const endsAt = Math.max(Date.now(), rest.endsAt + seconds * 1000);
  state.set({ ...rest, endsAt, readyAt: Math.min(rest.readyAt, endsAt) });
}

export function stopRest(): void {
  if (state.get()) state.set(null);
}
