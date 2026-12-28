"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Chevron } from "@/components/exercise";
import { extendRest, isOver, stopRest, useRest, type Rest } from "@/lib/rest-timer";
import { beep } from "@/lib/sound";
import { clock } from "@/lib/training/run";
import { useKeepAwake } from "@/lib/use-keep-awake";

/** The running rest above the tab bar, on every screen without a dock. Also what sounds when it ends. */
export function RestTimerBar() {
  const rest = useRest();
  // Keyed by its start, so each rest begins with a fresh clock.
  if (!rest) return null;
  return (
    <>
      {/* Lets the end of the page scroll out from under the bar. */}
      <div aria-hidden="true" className="h-36 shrink-0" />
      <Alarm key={rest.startedAt} rest={rest} />
      <section aria-label="Đếm giờ nghỉ" className="fixed inset-x-0 bottom-(--tabs-top) z-20 mx-auto max-w-md px-4 pb-2 in-data-dock:hidden">
        <div className="rounded-[22px] bg-float px-4 pt-3 pb-1 shadow-[0_10px_30px_rgba(6,14,16,0.32)] ring-1 ring-white/10 ring-inset on-stage">
          <Countdown key={rest.startedAt} rest={rest}>
            <NextUp rest={rest} />
          </Countdown>
        </div>
      </section>
    </>
  );
}

/** The running rest inside a dock. */
export function RestRow() {
  const rest = useRest();
  return rest ? (
    <section aria-label="Đếm giờ nghỉ">
      <Countdown key={rest.startedAt} rest={rest} />
    </section>
  ) : null;
}

function useNow(onTick?: (now: number) => void): number {
  const [now, setNow] = useState(() => Date.now());
  const tick = useEffectEvent(() => {
    const instant = Date.now();
    setNow(instant);
    onTick?.(instant);
  });
  useEffect(() => {
    const timer = setInterval(() => tick(), 250);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** There is one of these however many places show the time, so the end sounds once. */
function Alarm({ rest }: { rest: Rest }) {
  const [beeped, setBeeped] = useState(() => Date.now() >= rest.endsAt);
  useNow((now) => {
    if (now >= rest.endsAt && !beeped) {
      setBeeped(true);
      // Coming back to the app long after the end is no reason to beep.
      if (now - rest.endsAt < 5000) {
        beep("done");
        navigator.vibrate?.([200, 100, 200]);
      }
    }
    if (isOver(rest, now)) stopRest();
  });
  useKeepAwake();
  return null;
}

function Countdown({ rest, children }: { rest: Rest; children?: ReactNode }) {
  const now = useNow();
  const left = Math.ceil((rest.endsAt - now) / 1000);
  const ended = left <= 0;
  const ready = now >= rest.readyAt;
  const progress = Math.min(1, Math.max(0, rest.endsAt - now) / Math.max(1, rest.endsAt - rest.startedAt));

  return (
    <div>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-4">
        <p role="timer" className={`min-w-30 display text-[4.25rem] leading-[3.875rem] tabular-nums short:min-w-24 short:text-[3.25rem] short:leading-12 ${ready ? "text-accent" : ""}`}>
          {ended ? `+${clock(-left)}` : clock(left)}
        </p>
        <div className="min-w-0">
          <p role="status" className="text-sm font-semibold">
            {ended ? "Hết giờ nghỉ" : ready ? "Đủ tối thiểu, tập được rồi" : "Đang nghỉ"}
          </p>
          {children}
          <div className="mt-1 grid grid-cols-[1fr_1fr_2.75rem] gap-2">
            <TimerButton onClick={() => extendRest(-15)}>−15 giây</TimerButton>
            <TimerButton onClick={() => extendRest(15)}>+15 giây</TimerButton>
            <TimerButton label={ended ? "Đóng" : "Bỏ qua"} onClick={stopRest}>
              ✕
            </TimerButton>
          </div>
        </div>
      </div>
      <div className="mt-2.5 mb-3 h-1.25 overflow-hidden rounded-full bg-fill" aria-hidden="true">
        <div className={`h-full origin-left ${ready ? "bg-accent" : "bg-action"}`} style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}

/** What comes next. Tapping it leads there, from any screen. */
function NextUp({ rest: { next, href } }: { rest: Rest }) {
  if (!href) return <p className="truncate text-sm text-muted">{next}</p>;
  return (
    <Link href={href} className="relative flex items-center gap-1 text-sm text-accent after:absolute after:-inset-x-2 after:-top-6 after:-bottom-1">
      <span className="truncate">{next}</span>
      <Chevron className="-rotate-90" />
    </Link>
  );
}

function TimerButton({ onClick, label, children }: { onClick: () => void; label?: string; children: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="h-11 rounded-2xl bg-fill text-sm font-semibold whitespace-nowrap active:opacity-80">
      {children}
    </button>
  );
}
