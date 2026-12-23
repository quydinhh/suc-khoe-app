import { useSyncExternalStore } from "react";

/**
 * The countdown between two sets. It lives outside any screen and in local
 * storage, so it keeps counting while the owner looks something up or iOS
 * reloads the app. Times are epoch milliseconds.
 */
export type Rest = {
  /** What comes next: "Hiệp 2/3, Barbell Back Squat". */
  next: string;
  startedAt: number;
  /** Shortest useful rest is over. */
  readyAt: number;
  endsAt: number;
};

const KEY = "rest-timer";
/** An ended rest stays on screen this long, counting up. */
const LINGER_MS = 3 * 60_000;

let rest: Rest | null = null;
let restored = false;
const listeners = new Set<() => void>();

function isRest(value: unknown): value is Rest {
  const candidate = value as Rest | null;
  return typeof candidate?.next === "string" && [candidate.startedAt, candidate.readyAt, candidate.endsAt].every(Number.isFinite);
}

function restore(): void {
  restored = true;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (isRest(stored) && !isOver(stored, Date.now())) rest = stored;
  } catch {
    // Storage can be unavailable or hold something else; the timer then starts empty.
  }
}

function set(next: Rest | null): void {
  rest = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage the timer still works until the app is reloaded.
  }
  for (const listener of listeners) listener();
}

export function isOver({ endsAt }: Rest, now: number): boolean {
  return now > endsAt + LINGER_MS;
}

export function startRest(next: string, [shortest, longest]: readonly [number, number]): void {
  const startedAt = Date.now();
  set({ next, startedAt, readyAt: startedAt + shortest * 1000, endsAt: startedAt + longest * 1000 });
}

export function extendRest(seconds: number): void {
  if (!rest) return;
  const endsAt = Math.max(Date.now(), rest.endsAt + seconds * 1000);
  set({ ...rest, endsAt, readyAt: Math.min(rest.readyAt, endsAt) });
}

export function stopRest(): void {
  if (rest) set(null);
}

export function useRest(): Rest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => {
      if (!restored) restore();
      return rest;
    },
    () => null,
  );
}

let audio: AudioContext | null = null;

/** Browsers only let sound play after a tap, so call this from the tap that starts a rest. */
export function unlockSound(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume();
  } catch {
    audio = null;
  }
}

/** Three short beeps. */
export function beep(): void {
  if (!audio || audio.state !== "running") return;
  for (const offset of [0, 0.25, 0.5]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const at = audio.currentTime + offset;
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.2);
  }
}
