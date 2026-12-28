"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { stepsBackTo } from "@/lib/back-steps";

/** A link to the screen this one belongs to. Goes back to it when it was opened from there, so that the next step back does not come here again. */
export function BackLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "replace" | "onClick"> & { href: string }) {
  return (
    <Link
      {...props}
      href={href}
      replace
      onClick={(event) => {
        const steps = stepsBackTo(href);
        if (steps === 0) return;
        event.preventDefault();
        window.history.go(-steps);
      }}
    />
  );
}
