import { useEffect } from "react";

/** Keeps the screen on while `active`: a locked phone cannot beep. */
export function useKeepAwake(active = true) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | null = null;
    let wanted = true;
    async function acquire() {
      if (document.visibilityState !== "visible") return;
      try {
        const sentinel = await navigator.wakeLock?.request("screen");
        if (wanted) lock = sentinel ?? null;
        else void sentinel?.release();
      } catch {
        // Refused in low power mode, for example. The timers work without it.
      }
    }
    void acquire();
    // The browser drops the lock whenever the app goes to the background.
    document.addEventListener("visibilitychange", acquire);
    return () => {
      wanted = false;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [active]);
}
