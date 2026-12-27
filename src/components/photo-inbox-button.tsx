"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { fillInbox } from "@/lib/watch/inbox";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";
import { PhotoButton } from "./photo-button";

export function hasMetrics(readings: ScreenshotReadings): boolean {
  return Object.keys(readings.checkin?.metrics ?? {}).length > 0;
}

/** The photo button for screens without a form: it opens the form that fits the pictures. */
export function PhotoInboxButton({ today, ...button }: { today: string } & Pick<ComponentProps<typeof PhotoButton>, "label" | "look">) {
  const [summary, setSummary] = useState<string[]>([]);
  const router = useRouter();

  function open(readings: ScreenshotReadings) {
    if (!hasMetrics(readings) && readings.activities.length === 0) {
      setSummary(["Không tìm thấy số liệu nào trong ảnh. Thử ảnh chụp rõ cả màn hình, hoặc nhập tay."]);
      return;
    }
    setSummary([]);
    fillInbox(readings);
    const day = readings.checkin?.day;
    if (!hasMetrics(readings)) router.push("/activity");
    else router.push(day && day !== today ? `/checkin?day=${day}` : "/checkin");
  }

  return <PhotoButton {...button} maxDay={today} summary={summary} onRead={open} />;
}
