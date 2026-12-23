import { useSyncExternalStore } from "react";

/**
 * One value that lives outside any screen and in local storage, so it survives
 * moving around the app and iOS reloading it. `parse` turns whatever was stored
 * into a value, or null when it is unusable or out of date.
 */
export function createStoredState<T>(key: string, parse: (stored: unknown) => T | null) {
  let value: T | null = null;
  let restored = false;
  const listeners = new Set<() => void>();

  function get(): T | null {
    if (!restored) {
      restored = true;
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
    } catch {
      // Without storage the value still lasts until the app is reloaded.
    }
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /** Null while rendering on the server. */
  const use = () => useSyncExternalStore(subscribe, get, () => null);

  return { get, set, use };
}
