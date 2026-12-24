import type { ReactNode } from "react";

/** A screen that takes the place of a page which cannot be shown. */
export function Problem({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div role="alert" className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-3 px-5 py-10 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted">{text}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}
