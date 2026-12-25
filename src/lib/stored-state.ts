import { useSyncExternalStore } from "react";

/**
 * One value that lives outside any screen and in local storage, so it survives
 * moving around the app and iOS reloading it. `parse` turns whatever was stored
 * into a value, or null when it is unusable or out of date.
 */
export function createStoredState<T>(key: string, parse: (stored: unknown) => T | null) {
  let value: T | null = null;
  let restored = false;
  let kept = true;
  const listeners = new Set<() => void>();

  function get(): T | null {
    if (!restored) {
      restored = true;
      value = null;
      try {
        value = parse(JSON.parse(localStorage.getItem(key) ?? "null"));
      } catch {
        // Storage can be unavailable or hold something else; start empty then.
      }
    }
    return value;
  }

  function set(next: T | null): void {
    restored = true;
    value = next;
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
      kept = true;
    } catch {
      // Without storage the value still lasts until the app is reloaded.
      kept = next === null;
    }
    for (const listener of listeners) listener();
  }

  /** Another tab wrote the value: this one goes on from there, unless it holds something the phone had no room for. */
  function follow(event: StorageEvent) {
    if (!kept || (event.key !== key && event.key !== null)) return;
    restored = false;
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener("storage", follow);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", follow);
    };
  }

  /** False when the phone had no room for the latest value, so closing the app loses it. */
  const useKept = () => useSyncExternalStore(subscribe, () => kept, () => true);

  /** Null while rendering on the server. */
  const use = () => useSyncExternalStore(subscribe, get, () => null);

  return { get, set, use, useKept };
}
