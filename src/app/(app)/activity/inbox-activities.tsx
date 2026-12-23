"use client";

import { activityFormValues, type CardioSession } from "@/lib/activity-form";
import type { Session } from "@/lib/plan/sessions";
import type { ActivityReading } from "@/lib/watch/activity";
import { takeActivity, useInbox } from "@/lib/watch/inbox";
import { ActivityForm } from "./activity-form";

export type SessionsByDay = Record<string, Session>;

/** A run counts as whatever that day's plan had; without a plan, an indoor run stands in for a match. */
function sessionFor(reading: ActivityReading, planned: Session | undefined): CardioSession {
  if (reading.kind === "football") return "football";
  if (planned === "match_sim" || planned === "zone2") return planned;
  return reading.kind === "run" ? "match_sim" : "zone2";
}

/** A form for every match or run among the last picked pictures. */
export function InboxActivities({ sessions, today }: { sessions: SessionsByDay; today: string }) {
  const inbox = useInbox();
  return inbox?.activities.map(({ id, reading }) => {
    const day = reading.day ?? today;
    return (
      <ActivityForm
        key={id}
        initial={activityFormValues({ day, session: sessionFor(reading, sessions[day]), startTime: reading.startTime }, reading.metrics)}
        review={reading.day === null ? [...reading.review, "day"] : reading.review}
        source="screenshot"
        maxDay={today}
        onLeave={() => takeActivity(id)}
      />
    );
  });
}
