"use client";

import { createContext, useEffect, useRef, useState, type ReactNode } from "react";
import { showLift, type LiftLink } from "@/lib/training/lift-anchor";
import { liftAfter, liftToResume, type LiftProgress } from "@/lib/training/workout-flow";

type Lift = LiftProgress & { link: LiftLink };

export type Flow = {
  /** Keeps track of a lift for as long as it is on the page. */
  follow: (lift: Lift) => () => void;
  after: (order: number) => Lift | null;
};

export const FlowContext = createContext<Flow | null>(null);

/** Knows how far the main lifts are, so the page can lead from one to the next. */
export function WorkoutFlow({ live, children }: { live: boolean; children: ReactNode }) {
  const lifts = useRef(new Map<number, Lift>());
  const [flow] = useState<Flow>(() => ({
    follow: (lift) => {
      lifts.current.set(lift.order, lift);
      return () => lifts.current.delete(lift.order);
    },
    after: (order) => liftAfter([...lifts.current.values()], order),
  }));

  // Runs after the lifts have reported, on opening the workout and on coming back to it.
  useEffect(() => {
    const lift = live ? liftToResume([...lifts.current.values()]) : null;
    if (lift) showLift(lift.link.anchor, "instant");
  }, [live]);

  return <FlowContext value={flow}>{children}</FlowContext>;
}
