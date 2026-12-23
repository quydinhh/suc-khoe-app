"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const TABS = [
  { href: "/", label: "Hôm nay", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  {
    href: "/plan",
    label: "Lịch tuần",
    icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    // Session guides and the exercise library are reached from the plan.
    also: ["/workouts", "/exercises"],
  },
  { href: "/checkin", label: "Nhập liệu", icon: "M12 5v14M5 12h14", also: ["/activity"] },
  { href: "/progress", label: "Tiến bộ", icon: "M4 19h16M5 15l4.5-5 3.5 3 6-7M14.5 6H19v4.5" },
  {
    href: "/settings",
    label: "Cài đặt",
    icon: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4",
  },
] satisfies { href: string; label: string; icon: string; also?: string[] }[];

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
          const active =
            tab.href === "/" ? pathname === "/" : [tab.href, ...(tab.also ?? [])].some((path) => pathname.startsWith(path));
          return (
            <li key={tab.href} className="flex-1">
              <Link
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
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
