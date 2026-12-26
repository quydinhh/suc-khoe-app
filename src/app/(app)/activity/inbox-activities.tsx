"use client";

import { activityFormValues } from "@/lib/activity-form";
import type { Session } from "@/lib/plan/sessions";
import { sessionFor } from "@/lib/watch/activity";
import { takeActivity, useInbox } from "@/lib/watch/inbox";
import { ActivityForm } from "./activity-form";

export type SessionsByDay = Record<string, Session>;

/** A form for every match or run among the last picked pictures. */
export function InboxActivities({ sessions, today }: { sessions: SessionsByDay; today: string }) {
  const inbox = useInbox();
  return inbox?.activities.map(({ id, reading }) => {
    const day = reading.day ?? today;
    return (
      <ActivityForm
        key={id}
        initial={activityFormValues({ day, session: sessionFor(reading.kind, sessions[day]), startTime: reading.startTime }, reading.metrics)}
        review={reading.day === null ? [...reading.review, "day"] : reading.review}
        source="screenshot"
        maxDay={today}
        onLeave={() => takeActivity(id)}
      />
    );
  });
}
