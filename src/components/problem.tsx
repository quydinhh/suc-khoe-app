import type { ReactNode } from "react";
import { StageTitle } from "@/components/stage";

/** A screen that takes the place of a page which cannot be shown. */
export function Problem({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div role="alert" className="fixed inset-0 flex flex-col items-center justify-center overflow-y-auto bg-stage px-5 pb-[calc(var(--tabs-top)+2rem)] text-center on-stage">
      <StageTitle className="max-w-80">{title}</StageTitle>
      <p className="mt-2 text-muted">{text}</p>
      <div className="mt-5 w-full max-w-65">{children}</div>
    </div>
  );
}
