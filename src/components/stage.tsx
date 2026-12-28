import Link from "next/link";
import type { ReactNode } from "react";

/** The dark top of a screen, from edge to edge and up behind the status bar. Holds what matters most on it. */
export function Stage({ children, className = "", opened = false }: { children: ReactNode; className?: string; opened?: boolean }) {
  return (
    <section className={`relative -mx-4 overflow-hidden rounded-b-[30px] bg-stage px-5 pt-(--stage-top) pb-[1.375rem] on-stage ${opened ? "slide-in" : ""} ${className}`}>
      {children}
    </section>
  );
}

export function StageTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h1 className={`display text-[2.5rem] leading-[2.875rem] text-balance uppercase ${className}`}>{children}</h1>;
}

/** The row above a screen's title: the way back, and one thing on the right. */
export function StageBar({ back, children }: { back: { href: string; label: string }; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Link href={back.href} className="-ml-2 flex min-h-11 items-center gap-1 pr-3 font-semibold text-accent">
        <svg viewBox="0 0 24 24" className="h-5.5 w-5.5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 5-7 7 7 7" />
        </svg>
        {back.label}
      </Link>
      {children}
    </div>
  );
}
