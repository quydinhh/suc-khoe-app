"use client";

import { useState } from "react";
import { EnableReminders, useDeviceState } from "@/components/reminder-switch";
import { Card } from "@/components/ui";

const DISMISSED = "reminder-prompt-dismissed";

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED) !== null;
  } catch {
    return false;
  }
}

/** Offers notifications on the today screen until they are on or the owner passes. Settings keeps the switch. */
export function ReminderPrompt() {
  const [state, setState] = useDeviceState();
  const [hidden, setHidden] = useState(false);
  if (hidden || (state !== "off" && state !== "needs-install") || wasDismissed()) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // Without storage the offer comes back next time.
    }
    setHidden(true);
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Để app nhắc bạn</h2>
        <p className="text-sm text-muted">Nhắc nhập số liệu buổi sáng, nhắc giờ tập, và buổi tối nếu hôm đó còn thiếu. Ngày nghỉ cũng nhắc.</p>
      </div>
      <EnableReminders state={state} onChange={setState} />
      <button type="button" onClick={dismiss} className="h-11 text-sm font-medium text-muted">
        Để sau
      </button>
    </Card>
  );
}
