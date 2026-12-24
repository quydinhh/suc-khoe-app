"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { dayInTimeZone } from "@/lib/dates";

const CHECK_MS = 60_000;

/**
 * Loads the screen again once the day has changed. iOS keeps the app in memory
 * overnight, so in the morning it would still show yesterday. `day` is the one
 * the server last answered with.
 */
export function DayWatch({ day, timeZone }: { day: string; timeZone: string }) {
  const router = useRouter();
  const asked = useRef(day);

  const check = useEffectEvent(async () => {
    const now = dayInTimeZone(new Date(), timeZone);
    if (document.visibilityState !== "visible" || now === day || now === asked.current) return;
    // Without a connection a refresh would replace the app with an error page.
    const reachable = await fetch("/api/health", { cache: "no-store" }).then(
      (response) => response.ok,
      () => false,
    );
    if (!reachable) return;
    // Once per day, in case the phone's clock is wrong.
    asked.current = now;
    router.refresh();
  });

  useEffect(() => {
    const look = () => void check();
    const timer = setInterval(look, CHECK_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, []);

  return null;
}
