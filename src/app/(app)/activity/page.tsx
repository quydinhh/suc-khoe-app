import type { Metadata } from "next";
import { Suspense } from "react";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { activityFormValues, activityId, isCardioSession } from "@/lib/activity-form";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { getActivity } from "@/lib/training-log";
import { ownEffort } from "@/lib/training/conditioning";
import { ActivityEditor } from "./activity-editor";
import { recentSessions } from "./recent-sessions";

export const metadata: Metadata = { title: "Trận đấu, buổi chạy" };

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/", label: "Hôm nay" }} />
        <StageTitle>Trận đấu, buổi chạy</StageTitle>
      </Stage>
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
  const asked = isCardioSession(params.session) ? params.session : null;
  const sessions = await recentSessions(maxDay);
  const session = asked ?? sessions[day];
  const recorded = isCardioSession(session) ? await getActivity(day, session) : undefined;
  // Without a session in the link this is a new entry: what is saved is left alone, and only a session still open is filled in.
  const saved = asked ? recorded : undefined;
  const start = isCardioSession(session) && (asked || !recorded) ? session : "";

  return (
    <ActivityEditor
      latest={{
        day,
        version: `${start}:${saved ? saved.updatedAt.getTime() : "new"}`,
        isToday: picked === null,
        values: activityFormValues({ day, session: start, startTime: saved?.startTime, effort: saved && ownEffort(saved) }, saved ?? {}),
        edited: saved ? activityId(saved) : undefined,
      }}
      sessions={sessions}
      maxDay={maxDay}
    />
  );
}
