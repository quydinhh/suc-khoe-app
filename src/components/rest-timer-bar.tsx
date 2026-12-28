"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Chevron } from "@/components/exercise";
import { extendRest, isOver, stopRest, useRest, type Rest } from "@/lib/rest-timer";
import { beep } from "@/lib/sound";
import { showLift } from "@/lib/training/lift-anchor";
import { clock } from "@/lib/training/run";
import { useKeepAwake } from "@/lib/use-keep-awake";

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
        beep("done");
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
      className="fixed inset-x-0 bottom-(--tabs-top) z-20 mx-auto max-w-md px-4 pb-2"
    >
      <div className={`overflow-hidden rounded-[22px] bg-float shadow-[0_10px_30px_rgba(6,14,16,0.32)] ring-1 ring-inset on-stage ${ready ? "ring-accent" : "ring-white/10"}`}>
        <div className="flex items-center gap-3 px-4 py-2.5">
          <p role="timer" className={`w-20 text-[2.5rem] leading-11 tabular-nums display ${ready ? "text-accent" : ""}`}>
            {ended ? `+${clock(-left)}` : clock(left)}
          </p>
          <div className="min-w-0 flex-1 text-sm">
            <p role="status" className="font-medium">
              {status}
            </p>
            <NextUp rest={rest} />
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

/** What comes next. Tapping it leads there, from any screen. */
function NextUp({ rest: { next, lift } }: { rest: Rest }) {
  if (!lift) return <p className="truncate text-muted">{next}</p>;
  return (
    <Link
      href={lift.href}
      onClick={(event) => {
        // On the workout's own page the card is a short scroll away.
        if (showLift(lift.anchor)) event.preventDefault();
      }}
      className="relative flex items-center gap-1 text-accent after:absolute after:-inset-x-2 after:-top-7 after:-bottom-2"
    >
      <span className="truncate">{next}</span>
      <Chevron className="-rotate-90" />
    </Link>
  );
}

function TimerButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-2xl bg-fill text-sm font-semibold active:opacity-80">
      {children}
    </button>
  );
}
