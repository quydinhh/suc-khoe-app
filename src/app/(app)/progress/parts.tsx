import Link from "next/link";
import type { ReactNode } from "react";
import { Stage, StageTitle } from "@/components/stage";

const PARTS = [
  { href: "/progress", label: "Sức khỏe" },
  { href: "/progress/training", label: "Tập luyện" },
  { href: "/progress/history", label: "Lịch sử" },
] as const;

/** The dark top of the three parts of this tab. */
export function ProgressStage({ part, children }: { part: (typeof PARTS)[number]["label"]; children?: ReactNode }) {
  return (
    <Stage>
      <StageTitle>Tiến bộ</StageTitle>
      <nav aria-label="Phần của Tiến bộ" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-fill p-1">
        {PARTS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            // Like the parts of one screen: going back leaves the tab.
            replace
            aria-current={label === part ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold ${label === part ? "bg-foreground text-background" : "text-muted"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </Stage>
  );
}

/** While the screen of one number is on its way. */
export function DetailSkeleton() {
  return (
    <>
      <Stage opened>
        <div className="h-44" />
      </Stage>
      <PartSkeleton />
    </>
  );
}

export function PartSkeleton() {
  return <div aria-busy="true" className="h-96 animate-pulse rounded-[22px] bg-surface" />;
}
