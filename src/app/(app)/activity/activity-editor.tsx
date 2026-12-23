"use client";

import { useState } from "react";
import { hasMetrics } from "@/components/photo-inbox-button";
import { PhotoButton } from "@/components/photo-button";
import { Card } from "@/components/ui";
import type { ActivityFormValues } from "@/lib/activity-form";
import { fillInbox, useInbox } from "@/lib/watch/inbox";
import { ActivityForm } from "./activity-form";
import { InboxActivities, type SessionsByDay } from "./inbox-activities";

/** Matches and runs from pictures, or typed in when there is no picture. */
export function ActivityEditor({
  initial,
  sessions,
  maxDay,
}: {
  initial: ActivityFormValues;
  sessions: SessionsByDay;
  maxDay: string;
}) {
  const inbox = useInbox();
  const [summary, setSummary] = useState<string[]>([]);

  if (inbox && inbox.activities.length > 0) return <InboxActivities sessions={sessions} today={maxDay} />;
  return (
    <>
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-muted">Trong Huawei Health, mở buổi tập, bấm chia sẻ và lưu thành ảnh dài. Chọn ảnh đó ở đây, app tự điền số.</p>
        <PhotoButton
          maxDay={maxDay}
          summary={summary}
          onRead={(readings) => {
            fillInbox(readings);
            if (readings.activities.length > 0) return;
            setSummary([
              hasMetrics(readings)
                ? "Đây là ảnh số liệu buổi sáng. Mở mục Nhập liệu để lưu."
                : "Không tìm thấy buổi tập nào trong ảnh. Dùng ảnh chia sẻ dài của Huawei Health, hoặc nhập tay bên dưới.",
            ]);
          }}
        />
      </Card>
      <ActivityForm initial={initial} source="manual" maxDay={maxDay} />
    </>
  );
}
