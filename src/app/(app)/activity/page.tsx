import type { Metadata } from "next";
import { Suspense } from "react";
import { activityFormValues, activityId, isCardioSession } from "@/lib/activity-form";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { getActivity } from "@/lib/training-log";
import { ActivityEditor } from "./activity-editor";
import { recentSessions } from "./recent-sessions";

export const metadata: Metadata = { title: "Trận đấu, buổi chạy" };

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Trận đấu, buổi chạy</h1>
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse rounded-2xl bg-surface" />}>
        <ActivityContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ActivityContent({ searchParams }: Pick<PageProps<"/activity">, "searchParams">) {
  await requireOwner();
  const maxDay = today();
  const params = await searchParams;
  const picked = typeof params.day === "string" && isIsoDay(params.day) && params.day <= maxDay ? params.day : null;
  const day = picked ?? maxDay;
  const session = isCardioSession(params.session) ? params.session : "football";
  const [saved, sessions] = await Promise.all([getActivity(day, session), recentSessions(maxDay)]);

  return (
    <ActivityEditor
      latest={{
        day,
        version: `${session}:${saved ? saved.updatedAt.getTime() : "new"}`,
        isToday: picked === null,
        values: activityFormValues({ day, session, startTime: saved?.startTime, effort: saved?.effort }, saved ?? {}),
        edited: saved ? activityId({ day, session }) : undefined,
      }}
      sessions={sessions}
      maxDay={maxDay}
    />
  );
}
