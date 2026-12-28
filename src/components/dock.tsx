"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRest } from "@/lib/rest-timer";
import { RestRow } from "./rest-timer-bar";

let open = 0;

/**
 * The bar under the thumb on screens with one thing to do. It takes the place
 * of the tab bar while it is there, and shows the running rest. `tall` is for
 * one with more than a button in it.
 */
export function Dock({ children, label, tall }: { children: ReactNode; label: string; tall?: boolean }) {
  useEffect(() => {
    const { dataset } = document.documentElement;
    open += 1;
    dataset.dock = "";
    return () => {
      open -= 1;
      if (open === 0) delete dataset.dock;
    };
  }, []);
  return (
    <>
      {/* It is a little higher than the tab bar the page leaves room for. */}
      <div aria-hidden="true" className={`shrink-0 ${tall ? "h-28" : "h-14"}`} />
      <section
        aria-label={label}
        className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md rounded-t-[28px] bg-float px-4 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-[0_-10px_30px_rgba(6,14,16,0.28)] on-stage"
      >
        <RestRow />
        {children}
      </section>
    </>
  );
}

/** Longer than a double tap takes. */
const DOUBLE_TAP_MS = 700;

/** Around a button that means something else after every tap: the second of a double tap is dropped. */
export function OneTap({ children }: { children: ReactNode }) {
  const from = useRef(0);
  return (
    <div
      onClickCapture={(event) => {
        const now = performance.now();
        if (now < from.current) {
          event.preventDefault();
          event.stopPropagation();
        } else {
          from.current = now + DOUBLE_TAP_MS;
        }
      }}
    >
      {children}
    </div>
  );
}

/** Whether the shortest useful rest is still running. */
export function useIsResting(): boolean {
  const readyAt = useRest()?.readyAt ?? null;
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (readyAt === null) return;
    const timer = setTimeout(() => setOver(readyAt), readyAt - Date.now());
    return () => clearTimeout(timer);
  }, [readyAt]);
  return readyAt !== null && over !== readyAt;
}
