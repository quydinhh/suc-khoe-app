import type { ReactNode } from "react";
import type { Session } from "@/lib/plan/sessions";
import { GUIDES, type Tone } from "@/lib/training/guides";

/** Class names per tone. Written out in full so Tailwind can find them. */
export const TONE_CLASS: Record<Tone, { text: string; tint: string; bar: string; border: string }> = {
  strength: { text: "text-strength", tint: "bg-strength/10", bar: "bg-strength", border: "border-strength/30" },
  intense: { text: "text-intense", tint: "bg-intense/10", bar: "bg-intense", border: "border-intense/30" },
  easy: { text: "text-easy", tint: "bg-easy/10", bar: "bg-easy", border: "border-easy/30" },
  rest: { text: "text-muted", tint: "bg-muted/10", bar: "bg-border", border: "border-border" },
};

const ICON: Record<Session, ReactNode> = {
  strength_a: <path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />,
  strength_b: <path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />,
  football: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m12 7.5 4.3 3.1-1.6 5H9.3l-1.6-5zM12 3v4.5M20.6 9.3l-4.3 1.3M17.3 19.3l-2.6-3.7M6.7 19.3l2.6-3.7M3.4 9.3l4.3 1.3" />
    </>
  ),
  match_sim: <path d="M3 17h3l3-10 4 12 3-8 1.5 3H21" />,
  zone2: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />,
  rest: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />,
};

/** The session's icon on a tile in its tone color. */
export function SessionIcon({ session, size = "md" }: { session: Session; size?: "md" | "lg" }) {
  const tone = TONE_CLASS[GUIDES[session].tone];
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${tone.tint} ${tone.text} ${
        size === "lg" ? "h-14 w-14 rounded-2xl" : "h-10 w-10 rounded-xl"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className={size === "lg" ? "h-7 w-7" : "h-5 w-5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {ICON[session]}
      </svg>
    </span>
  );
}
