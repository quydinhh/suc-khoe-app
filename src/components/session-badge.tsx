import type { ReactNode } from "react";
import type { Session } from "@/lib/plan/sessions";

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

export function SessionGlyph({ session, className }: { session: Session; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON[session]}
    </svg>
  );
}

/** The session's icon on a quiet tile. */
export function SessionIcon({ session }: { session: Session }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fill">
      <SessionGlyph session={session} className="h-5 w-5" />
    </span>
  );
}
