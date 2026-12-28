"use client";

import { useState } from "react";
import { DeleteButton } from "@/components/delete-button";
import { NewDayNote } from "@/components/new-day-note";
import { hasMetrics } from "@/components/photo-inbox-button";
import { PhotoButton } from "@/components/photo-button";
import { Card } from "@/components/ui";
import { activityFormValues, EDITED_FIELD, type ActivityFormValues } from "@/lib/activity-form";
import type { Session } from "@/lib/plan/sessions";
import { useSteadyForm } from "@/lib/use-steady-form";
import { sessionFor } from "@/lib/watch/activity";
import { fillInbox, takeActivity, useInbox } from "@/lib/watch/inbox";
import { deleteActivityAction } from "./actions";
import { ActivityForm } from "./activity-form";

export type SessionsByDay = Record<string, Session>;

/** Matches and runs from pictures, one at a time, or typed in when there is no picture. */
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

  if (inbox && inbox.activities.length > 0) {
    const [{ id, reading }, ...others] = inbox.activities;
    const day = reading.day ?? maxDay;
    return (
      <ActivityForm
        key={id}
        initial={activityFormValues({ day, session: sessionFor(reading.kind, sessions[day]), startTime: reading.startTime }, reading.metrics)}
        review={reading.day === null ? [...reading.review, "day"] : reading.review}
        source="screenshot"
        maxDay={maxDay}
        others={others.length}
        onLeave={() => takeActivity(id)}
      />
    );
  }

  return (
    <div onInput={touch} data-touched={isTouched || undefined} className="contents">
      <ActivityForm key={`${start.day}:${start.version}`} initial={start.values} edited={edited} source="manual" maxDay={maxDay}>
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">Nhập bằng ảnh Huawei Health</h2>
            <p className="text-sm text-muted">Ảnh dài từ nút chia sẻ của buổi tập.</p>
          </div>
          <PhotoButton
            maxDay={maxDay}
            look="quiet"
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
      </ActivityForm>
      {edited ? (
        <DeleteButton key={edited} action={deleteActivityAction} name={EDITED_FIELD} value={edited}>
          Xóa buổi này
        </DeleteButton>
      ) : null}
    </div>
  );
}
