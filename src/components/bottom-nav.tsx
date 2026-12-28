"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { openedFrom, TABS } from "./tabs";

export function BottomNav() {
  return (
    // The path of a page with a dynamic segment, and what follows any path, are unknown while prerendering.
    <Suspense fallback={<Tabs pathname="" />}>
      <CurrentTabs />
    </Suspense>
  );
}

function CurrentTabs() {
  const pathname = usePathname();
  return <Tabs pathname={openedFrom(useSearchParams().get("back"), null)?.href ?? pathname} />;
}

function Tabs({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Điều hướng chính"
      // A screen with a bar of its own for the thumb takes the place of the tabs, see dock.tsx.
      className="fixed inset-x-4 bottom-(--tabs-bottom) z-10 mx-auto max-w-md rounded-[28px] bg-float p-1.25 shadow-[0_10px_30px_rgba(6,14,16,0.32)] ring-1 ring-white/10 transition-transform duration-300 ring-inset on-stage in-data-dock:pointer-events-none in-data-dock:translate-y-[170%]"
    >
      <ul className="flex">
        {TABS.map((tab) => {
          const active = (tab.href !== "/" && pathname.startsWith(tab.href)) || pathname === tab.href || (tab.also ?? []).some((path) => pathname.startsWith(path));
          const Anchor = tab.external ? "a" : Link;
          return (
            <li key={tab.href} className="flex-1">
              <Anchor
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-13 flex-col items-center justify-center gap-0.5 rounded-[23px] text-[0.6875rem] leading-3.25 font-medium transition-transform active:scale-95 ${
                  active ? "bg-white/14 text-foreground" : "text-muted"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={tab.icon} />
                </svg>
                {tab.label}
              </Anchor>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
