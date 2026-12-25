import { useSyncExternalStore } from "react";
import { SIGNED_OUT } from "@/lib/signed-out";

let needed = false;
const listeners = new Set<() => void>();

export function setSignInNeeded(next: boolean): void {
  needed = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the session ended while a screen was open. */
export const useSignInNeeded = () =>
  useSyncExternalStore(
    subscribe,
    () => needed,
    () => false,
  );

/** What to say about a request that failed: `otherwise`, unless the session has ended, which also brings up the password field. */
export function explainFailure(error: unknown, otherwise: string): string {
  if (!(error instanceof Error) || error.message !== SIGNED_OUT) return otherwise;
  setSignInNeeded(true);
  return "Cần đăng nhập lại ở đầu màn hình, rồi bấm lần nữa.";
}
