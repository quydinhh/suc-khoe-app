"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { TABS } from "./tabs";

export function BottomNav() {
  return (
    // The path of a page with a dynamic segment is unknown while prerendering.
    <Suspense fallback={<Tabs pathname="" />}>
      <CurrentTabs />
    </Suspense>
  );
}

function CurrentTabs() {
  return <Tabs pathname={usePathname()} />;
}

function Tabs({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map((tab) => {
          const active = (tab.href !== "/" && pathname.startsWith(tab.href)) || pathname === tab.href || (tab.also ?? []).some((path) => pathname.startsWith(path));
          const Anchor = tab.external ? "a" : Link;
          return (
            <li key={tab.href} className="flex-1">
              <Anchor
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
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
