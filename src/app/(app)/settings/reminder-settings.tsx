"use client";

import { useState } from "react";
import { EnableReminders, turnOff, useDeviceState } from "@/components/reminder-switch";
import { explainFailure } from "@/lib/sign-in-again";
import { FIRST_REMINDER_HOUR, LAST_REMINDER_HOUR, type ReminderHours } from "@/lib/push/reminders";
import { saveHours, sendTestReminder } from "./reminder-actions";

const REMINDERS = [
  { key: "morningHour", label: "Nhập số liệu sáng", hint: "Chỉ nhắc khi chưa có số liệu" },
  { key: "trainingHour", label: "Giờ tập", hint: "Chỉ nhắc ngày có buổi tập" },
  { key: "eveningHour", label: "Kiểm tra buổi tối", hint: "Khi còn thiếu số liệu, kèm tổng kết tối Chủ Nhật" },
] as const satisfies { key: keyof ReminderHours; label: string; hint: string }[];

const HOURS = Array.from({ length: LAST_REMINDER_HOUR - FIRST_REMINDER_HOUR + 1 }, (_, index) => String(FIRST_REMINDER_HOUR + index));

export function ReminderSettings({ hours }: { hours: ReminderHours }) {
  const [state, setState] = useDeviceState();
  const [values, setValues] = useState(() => ({
    morningHour: String(hours.morningHour ?? ""),
    trainingHour: String(hours.trainingHour ?? ""),
    eveningHour: String(hours.eveningHour ?? ""),
  }));
  const [message, setMessage] = useState<string | null>(null);

  async function run(work: () => Promise<string>) {
    setMessage("Đang xử lý…");
    try {
      setMessage(await work());
    } catch (error) {
      console.error("Changing reminders failed", error);
      setMessage(explainFailure(error, "Chưa làm được. Kiểm tra mạng rồi thử lại."));
    }
  }

  function changeHour(key: keyof ReminderHours, value: string) {
    const next = { ...values, [key]: value };
    setValues(next);
    void run(async () => ((await saveHours(next)).ok ? "Đã lưu giờ nhắc." : "Giờ nhắc không hợp lệ."));
  }

  return (
    <div className="flex flex-col gap-4">
      {state === null ? <div aria-busy="true" className="h-12 animate-pulse rounded-xl bg-background" /> : <EnableReminders state={state} onChange={setState} />}

      <ul className="flex flex-col gap-3">
        {REMINDERS.map(({ key, label, hint }) => (
          <li key={key}>
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
              <select
                value={values[key]}
                onChange={(event) => changeHour(key, event.target.value)}
                className="h-11 w-24 shrink-0 rounded-xl border border-border bg-background px-2"
              >
                <option value="">Tắt</option>
                {HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour}:00
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Có thể trễ khoảng 15 phút.</p>

      {state === "on" ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => run(async () => ((await sendTestReminder()).sent > 0 ? "Đã gửi, thông báo sẽ hiện sau vài giây." : "Không gửi được. Tắt rồi bật lại thông báo."))}
            className="h-11 rounded-xl border border-border bg-background text-sm font-medium"
          >
            Gửi thử
          </button>
          <button
            type="button"
            onClick={() =>
              run(async () => {
                await turnOff();
                setState("off");
                return "Đã tắt thông báo trên máy này.";
              })
            }
            className="h-11 rounded-xl border border-border bg-background text-sm font-medium text-danger"
          >
            Tắt trên máy này
          </button>
        </div>
      ) : null}

      <p role="status" className="text-sm text-muted empty:hidden">
        {message}
      </p>
    </div>
  );
}
