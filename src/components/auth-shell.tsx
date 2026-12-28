import type { ReactNode } from "react";
import { Figure } from "@/components/figure";
import { StageTitle } from "@/components/stage";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-stage on-stage">
      <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col gap-4 overflow-hidden px-5 pt-[calc(env(safe-area-inset-top)+16rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] short:pt-[calc(env(safe-area-inset-top)+9.5rem)]">
        <Figure name="squat" className="top-[calc(env(safe-area-inset-top)+0.5rem)] left-1/2 w-93 -translate-x-1/2 short:w-58" />
        <div className="relative">
          <StageTitle className="text-[3.25rem]! leading-[3.5rem]!">{title}</StageTitle>
          <p className="text-muted">{subtitle}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
