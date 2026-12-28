"use client";

import { useEffect, type ReactNode } from "react";

let open = 0;

/** The bar under the thumb on screens with one thing to do. It takes the place of the tab bar while it is there. */
export function Dock({ children, label }: { children: ReactNode; label: string }) {
  useEffect(() => {
    const { dataset } = document.documentElement;
    open += 1;
    dataset.dock = "";
    return () => {
      open -= 1;
      if (open === 0) delete dataset.dock;
    };
  }, []);
  return (
    <section
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md rounded-t-[28px] bg-float px-4 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-[0_-10px_30px_rgba(6,14,16,0.28)] on-stage"
    >
      {children}
    </section>
  );
}
