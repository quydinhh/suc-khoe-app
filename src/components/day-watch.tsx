"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { dayInTimeZone } from "@/lib/dates";

const CHECK_MS = 60_000;
/** Away for this long, and another device, a reminder or Claude may have brought something new. */
const AWAY_MS = 60_000;

/** Whether a form on the screen holds something that was typed and not saved. Next keeps the screens visited before mounted but hidden. */
function isTyping(): boolean {
  const isShown = (element: Element) => element.getClientRects().length > 0;
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("form input:not([type=hidden]), form textarea");
  return [...document.querySelectorAll("[data-touched] form")].some(isShown) || [...fields].some((field) => field.value !== field.defaultValue && isShown(field));
}

/**
 * Loads the screen again once the day has changed. iOS keeps the app in memory
 * overnight, so in the morning it would still show yesterday. `day` is the one
 * the server last answered with.
 */
export function DayWatch({ day, timeZone }: { day: string; timeZone: string }) {
  const router = useRouter();
  const asked = useRef(day);
  const hiddenAt = useRef<number | null>(null);

  const check = useEffectEvent(async () => {
    const now = dayInTimeZone(new Date(), timeZone);
    if (document.visibilityState !== "visible") {
      hiddenAt.current ??= Date.now();
      return;
    }
    const wasAway = hiddenAt.current !== null && Date.now() - hiddenAt.current >= AWAY_MS;
    const isNewDay = now !== day && now !== asked.current;
    if (!wasAway && !isNewDay) {
      hiddenAt.current = null;
      return;
    }
    // New numbers would start the form over. They can wait until it is saved or left.
    if (!isNewDay && isTyping()) return;
    // Without a connection a refresh would replace the app with an error page.
    const reachable = await fetch("/api/health", { cache: "no-store" }).then(
      (response) => response.ok,
      () => false,
    );
    if (!reachable) return;
    // Once per day, in case the phone's clock is wrong.
    asked.current = now;
    hiddenAt.current = null;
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
