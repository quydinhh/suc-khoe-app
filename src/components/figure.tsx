import Image from "next/image";
import type { ReactNode } from "react";
import type { Session } from "@/lib/plan/sessions";

const FIGURES = {
  squat: { src: "/figures/squat.webp", still: "/figures/squat-still.webp" },
  run: { src: "/figures/run.webp", still: "/figures/run-still.webp" },
  kick: { src: "/figures/kick.webp", still: null },
  sit: { src: "/figures/sit.webp", still: null },
} as const;

export type FigureName = keyof typeof FIGURES;

/** The person from the exercise pictures, fading into the dark top of a screen. Place it with `className`, away from anything that covers the head. */
export function Figure({ name, className }: { name: FigureName; className: string }) {
  const { src, still } = FIGURES[name];
  return (
    <picture className={`pointer-events-none absolute block aspect-4/3 figure-fade ${className}`}>
      {still ? <source media="(prefers-reduced-motion: reduce)" srcSet={still} /> : null}
      <Image src={src} alt="" fill unoptimized priority className="object-contain" />
    </picture>
  );
}

const OF_SESSION: Record<Session, FigureName> = { strength_a: "squat", strength_b: "squat", match_sim: "run", zone2: "run", football: "kick", rest: "sit" };
/** Placed so that nothing on the left or above covers the head. */
const PLACE: Record<FigureName, string> = {
  squat: "-top-11.5 -right-15.5 w-90 max-[389px]:-top-6",
  run: "-top-3 -right-13.5 w-75",
  kick: "-top-2 -right-12 w-74.5",
  sit: "-top-5 -right-12.5 w-79.5",
};

/** Doing the session, at the right of a `relative` box about 47 high that starts right below a row of buttons. */
export function SessionFigure({ session }: { session: Session }) {
  const name = OF_SESSION[session];
  return <Figure name={name} className={`${PLACE[name]} max-[389px]:[zoom:0.85]`} />;
}

/** The figure next to what a session's screen is about. */
export function SessionScene({ session, children }: { session: Session; children: ReactNode }) {
  return (
    <div className="relative flex min-h-47 flex-col justify-end max-[389px]:min-h-41">
      <SessionFigure session={session} />
      <div className="relative max-w-60">{children}</div>
    </div>
  );
}
