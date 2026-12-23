import type { Pace } from "@/lib/training/run";

/** Background per speed. Written out in full so Tailwind can find them. */
export const PACE_COLOR: Record<Pace, string> = {
  fast: "bg-pace-fast",
  steady: "bg-pace-steady",
  jog: "bg-pace-jog",
  walk: "bg-pace-walk",
};
