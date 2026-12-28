export type Tab = {
  href: string;
  label: string;
  icon: string;
  /** Other pages that belong to this tab. */
  also?: string[];
  /** A static page outside the Next.js router, so it needs a full page load. */
  external?: boolean;
};

/** The tab bar. scripts/sync-coach.mjs draws the same one on the coach page. */
export const TABS: Tab[] = [
  {
    href: "/",
    label: "Hôm nay",
    icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    // The forms behind "Nhập tay" and the photo button, and what Claude wrote before.
    also: ["/checkin", "/activity", "/analyses"],
  },
  {
    href: "/plan",
    label: "Lịch tuần",
    icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    // Session guides and the exercise library are reached from the plan.
    also: ["/workouts", "/exercises"],
  },
  {
    href: "/coach",
    label: "Coach",
    icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.6-3.8 3-6 6.5-6s5.9 2.2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.3M18 14.3c2 .8 3.2 2.8 3.5 5.7",
    external: true,
  },
  { href: "/progress", label: "Tiến bộ", icon: "M4 19h16M5 15l4.5-5 3.5 3 6-7M14.5 6H19v4.5" },
  { href: "/settings", label: "Cài đặt", icon: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" },
];

/** Screens that others are opened from, by the name that `?back=` gives them. A screen that has only one way in needs none. */
const OPENERS = {
  today: { href: "/", label: "Hôm nay" },
  history: { href: "/progress/history", label: "Lịch sử" },
} as const;

/** The screen that `?back=` names, or `usual`. */
export function openedFrom<T>(back: unknown, usual: T): { href: string; label: string } | T {
  return typeof back === "string" && Object.hasOwn(OPENERS, back) ? OPENERS[back as keyof typeof OPENERS] : usual;
}
