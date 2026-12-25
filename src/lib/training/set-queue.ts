import { explainFailure } from "@/lib/sign-in-again";
import { createStoredState } from "@/lib/stored-state";
import type { LoggedSet } from "./progression";
import type { ExerciseId } from "./exercises";

/** The finished sets of one exercise on one day, always all of them. */
export type SetsToSave = {
  day: string;
  session: "strength_a" | "strength_b";
  exercise: ExerciseId;
  /** Whether `kg` is one side of the bar on the page that wrote it. */
  perSide: boolean;
  sets: LoggedSet[];
  rir: number | null;
};

export type SaveResult = { ok: true } | { ok: false; reason: "invalid" | "outdated" };
type Send = (sets: SetsToSave) => Promise<SaveResult>;

/** `sending` right after a tap, `waiting` once an attempt has failed, otherwise why the server said no. */
export type Unsent = SetsToSave & { state: "sending" | "waiting" | "invalid" | "outdated" };
type Queue = Readonly<Record<string, Unsent>>;

const RETRY_MS = 20_000;

const isRefused = ({ state }: Unsent) => state === "invalid" || state === "outdated";
const keyOf = ({ day, exercise }: Pick<SetsToSave, "day" | "exercise">) => `${day} ${exercise}`;

export function parseQueue(stored: unknown): Queue | null {
  if (typeof stored !== "object" || stored === null) return null;
  const entries = Object.entries(stored as Record<string, Partial<Unsent> | null>).filter(
    ([, entry]) => typeof entry?.day === "string" && typeof entry.exercise === "string" && Array.isArray(entry.sets),
  );
  // Whatever was on its way when the app closed may not have arrived.
  return Object.fromEntries(entries.map(([key, entry]) => [key, { ...entry, state: entry?.state === "sending" ? "waiting" : entry?.state } as Unsent]));
}

/**
 * Sets are written to the phone first and sent afterwards, so a set logged in
 * a basement gym outlives a reload. One exercise has one entry: a newer one
 * replaces it, since it holds all sets.
 */
const queue = createStoredState<Queue>("unsent-sets", parseQueue);
let send: Send | null = null;
let running = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const all = (): Queue => queue.get() ?? {};

function put(key: string, entry: Unsent | null): void {
  const next = { ...all() };
  if (entry) next[key] = entry;
  else delete next[key];
  queue.set(Object.keys(next).length > 0 ? next : null);
}

function sendIn(delay: number): void {
  clearTimeout(timer);
  timer = setTimeout(() => void sendUnsent(), delay);
}

/** Keeps the sets on the phone and sends them, after a pause while the owner is still typing. */
export function saveSetsSoon(sets: SetsToSave, delay = 0): void {
  put(keyOf(sets), { ...sets, state: "sending" });
  sendIn(delay);
}

/** Forgets sets the server refused, which brings back what it has. */
export function dropUnsent(sets: Pick<SetsToSave, "day" | "exercise">): void {
  put(keyOf(sets), null);
}

/** Sends everything that is waiting, one exercise after the other, until the connection fails. */
export async function sendUnsent(): Promise<void> {
  if (running || !send) return;
  running = true;
  clearTimeout(timer);
  try {
    for (;;) {
      const next = Object.entries(all()).find(([, entry]) => !isRefused(entry));
      if (!next) return;
      const [key, entry] = next;
      const { day, session, exercise, perSide, sets, rir } = entry;
      const result = await send({ day, session, exercise, perSide, sets, rir });
      // Changed while it was on its way: the newer sets are still to be sent.
      if (all()[key] !== entry) continue;
      put(key, result.ok ? null : { ...entry, state: result.reason });
    }
  } catch (error) {
    // No connection, an expired session or an error on the server. Nothing is lost, so try again later.
    explainFailure(error, "");
    for (const [key, entry] of Object.entries(all())) if (entry.state === "sending") put(key, { ...entry, state: "waiting" });
    sendIn(RETRY_MS);
  } finally {
    running = false;
  }
}

/** Starts sending with `sender`, now and whenever the app comes back or the phone finds a network. */
export function startSending(sender: Send): () => void {
  send = sender;
  const wake = () => {
    if (document.visibilityState === "visible") void sendUnsent();
  };
  wake();
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  return () => {
    send = null;
    clearTimeout(timer);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
  };
}

/** Whether the phone had room for them. */
export const useAreSetsKept = queue.useKept;

/** Everything not sent yet. Empty while rendering on the server and while hydrating. */
export function useUnsent(): readonly Unsent[] {
  return Object.values(queue.use() ?? {});
}
