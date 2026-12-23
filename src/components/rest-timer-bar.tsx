"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { beep, extendRest, isOver, stopRest, useRest, type Rest } from "@/lib/rest-timer";

/** The running rest above the tab bar, on every screen. */
export function RestTimerBar() {
  const rest = useRest();
  // Keyed by its start, so each rest begins with a fresh clock.
  if (!rest) return null;
  return (
    <>
      {/* Lets the end of the page scroll out from under the bar. */}
      <div aria-hidden="true" className="h-36 shrink-0" />
      <Countdown key={rest.startedAt} rest={rest} />
    </>
  );
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Countdown({ rest }: { rest: Rest }) {
  const [now, setNow] = useState(() => Date.now());
  const [beeped, setBeeped] = useState(() => Date.now() >= rest.endsAt);

  const tick = useEffectEvent(() => {
    const instant = Date.now();
    setNow(instant);
    if (instant >= rest.endsAt && !beeped) {
      setBeeped(true);
      // Coming back to the app long after the end is no reason to beep.
      if (instant - rest.endsAt < 5000) {
        beep();
        navigator.vibrate?.([200, 100, 200]);
      }
    }
    if (isOver(rest, instant)) stopRest();
  });

  useEffect(() => {
    const timer = setInterval(() => tick(), 250);
    return () => clearInterval(timer);
  }, []);

  useKeepAwake();

  const left = Math.ceil((rest.endsAt - now) / 1000);
  const ended = left <= 0;
  const ready = now >= rest.readyAt;
  const progress = Math.min(1, (now - rest.startedAt) / Math.max(1, rest.endsAt - rest.startedAt));
  const status = ended ? "Hết giờ nghỉ" : ready ? "Nghỉ đủ tối thiểu, tập được rồi" : "Đang nghỉ";

  return (
    <section
      aria-label="Đếm giờ nghỉ"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md px-3 pb-2"
    >
      <div className={`overflow-hidden rounded-2xl border bg-surface shadow-lg ${ready ? "border-accent" : "border-border"}`}>
        <div className="flex items-center gap-3 px-4 py-2.5">
          <p role="timer" className={`w-20 text-3xl font-bold tabular-nums ${ready ? "text-accent" : ""}`}>
            {ended ? `+${clock(-left)}` : clock(left)}
          </p>
          <div className="min-w-0 flex-1 text-sm">
            <p role="status" className="font-medium">
              {status}
            </p>
            <p className="truncate text-muted">{rest.next}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 px-3 pb-3">
          <TimerButton onClick={() => extendRest(-15)}>−15 giây</TimerButton>
          <TimerButton onClick={() => extendRest(15)}>+15 giây</TimerButton>
          <TimerButton onClick={stopRest}>{ended ? "Đóng" : "Bỏ qua"}</TimerButton>
        </div>
        <div className="h-1 bg-border" aria-hidden="true">
          <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </section>
  );
}

function TimerButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-xl bg-background text-sm font-semibold active:opacity-80">
      {children}
    </button>
  );
}

/** Keeps the screen on while resting: a locked phone cannot beep. */
function useKeepAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let active = true;
    async function acquire() {
      if (document.visibilityState !== "visible") return;
      try {
        const sentinel = await navigator.wakeLock?.request("screen");
        if (active) lock = sentinel ?? null;
        else void sentinel?.release();
      } catch {
        // Refused in low power mode, for example. The countdown works without it.
      }
    }
    void acquire();
    // The browser drops the lock whenever the app goes to the background.
    document.addEventListener("visibilitychange", acquire);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, []);
}
