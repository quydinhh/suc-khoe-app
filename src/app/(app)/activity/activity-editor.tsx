"use client";

import { useState } from "react";
import { hasMetrics } from "@/components/photo-inbox-button";
import { DeleteButton } from "@/components/delete-button";
import { NewDayNote } from "@/components/new-day-note";
import { PhotoButton } from "@/components/photo-button";
import { Card } from "@/components/ui";
import { EDITED_FIELD, type ActivityFormValues } from "@/lib/activity-form";
import { useSteadyForm } from "@/lib/use-steady-form";
import { fillInbox, useInbox } from "@/lib/watch/inbox";
import { deleteActivityAction } from "./actions";
import { ActivityForm } from "./activity-form";
import { InboxActivities, type SessionsByDay } from "./inbox-activities";

/** Matches and runs from pictures, or typed in when there is no picture. */
export function ActivityEditor({
  latest,
  sessions,
  maxDay,
}: {
  latest: {
    day: string;
    version: string;
    isToday: boolean;
    values: ActivityFormValues;
    /** The saved activity being corrected, from `activityId`. */
    edited?: string;
  };
  sessions: SessionsByDay;
  maxDay: string;
}) {
  const inbox = useInbox();
  const [summary, setSummary] = useState<string[]>([]);
  const { start, isKept, isTouched, moveOn, touch } = useSteadyForm(latest);
  const { edited } = start;

  if (inbox && inbox.activities.length > 0) return <InboxActivities sessions={sessions} today={maxDay} />;
  return (
    <>
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-muted">Dùng ảnh dài từ nút chia sẻ của buổi tập trong Huawei Health.</p>
        <PhotoButton
          maxDay={maxDay}
          summary={summary}
          onRead={(readings) => {
            fillInbox(readings);
            if (readings.activities.length > 0) return;
            setSummary([
              hasMetrics(readings)
                ? "Đây là ảnh số liệu buổi sáng. Bấm “Nhập tay giấc ngủ” ở Hôm nay để lưu."
                : "Không tìm thấy buổi tập nào trong ảnh. Dùng ảnh chia sẻ dài của Huawei Health, hoặc nhập tay bên dưới.",
            ]);
          }}
        />
      </Card>
      {isKept ? <NewDayNote day={start.day} onMoveOn={moveOn} /> : null}
      <div onInput={touch} data-touched={isTouched || undefined} className="contents">
        <ActivityForm key={`${start.day}:${start.version}`} initial={start.values} edited={edited} source="manual" maxDay={maxDay} />
      </div>
      {edited ? (
        <DeleteButton key={edited} action={deleteActivityAction} name={EDITED_FIELD} value={edited}>
          Xóa buổi này
        </DeleteButton>
      ) : null}
    </>
  );
}
