import { useSyncExternalStore } from "react";
import type { ActivityReading } from "./activity";
import type { WatchReading } from "./parse";
import type { ScreenshotReadings } from "./read-screenshots";

/**
 * The last pictures read, kept in memory between the screen they were picked on
 * and the form that shows them. Nothing is saved until the owner confirms.
 */
export type InboxActivity = { id: string; reading: ActivityReading };
export type Inbox = {
  id: number;
  checkin: WatchReading | null;
  activities: InboxActivity[];
  /** The form switched to the pictures' day by itself. */
  moved: boolean;
};

let inbox: Inbox | null = null;
let count = 0;
const listeners = new Set<() => void>();

function set(next: Inbox | null) {
  inbox = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInbox(): Inbox | null {
  return useSyncExternalStore(
    subscribe,
    () => inbox,
    () => null,
  );
}

export function fillInbox({ checkin, activities }: ScreenshotReadings, moved = false): void {
  count += 1;
  const id = count;
  set({ id, checkin, activities: activities.map((reading, index) => ({ id: `${id}-${index}`, reading })), moved });
}

export function takeCheckin(): void {
  if (inbox?.checkin) set({ ...inbox, checkin: null });
}

export function takeActivity(id: string): void {
  if (inbox) set({ ...inbox, activities: inbox.activities.filter((activity) => activity.id !== id) });
}
