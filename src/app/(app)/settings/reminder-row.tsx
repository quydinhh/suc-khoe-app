"use client";

import { useState } from "react";
import { RowIcon, Rows } from "@/components/rows";
import { SheetRow } from "@/components/sheet";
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

/** What the phone reminds of, and when. Without permission to notify the hours mean nothing, so the row says that first. */
export function ReminderRow({ hours }: { hours: ReminderHours }) {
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

  const on = REMINDERS.map(({ key }) => values[key]).filter((hour) => hour !== "");
  const status = state === null ? null : state !== "on" ? "Chưa bật" : on.length > 0 ? on.map((hour) => `${hour}:00`).join(", ") : "Tắt";

  return (
    <SheetRow sheet="Nhắc nhở" title="Nhắc nhở" icon={<RowIcon path="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20h4" />} value={status}>
      {state === null ? <div aria-busy="true" className="h-12 animate-pulse rounded-2xl bg-fill" /> : <EnableReminders state={state} onChange={setState} />}

      <Rows>
        {REMINDERS.map(({ key, label, hint }) => (
          <label key={key} className="flex min-h-13 items-center justify-between gap-3 py-2">
            <span>
              <span className="block">{label}</span>
              <span className="block text-sm text-muted">{hint}</span>
            </span>
            <select
              value={values[key]}
              onChange={(event) => changeHour(key, event.target.value)}
              className="h-11 w-24 shrink-0 rounded-[14px] border border-border bg-surface px-2.5"
            >
              <option value="">Tắt</option>
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {hour}:00
                </option>
              ))}
            </select>
          </label>
        ))}
      </Rows>
      <p className="px-1 text-sm text-muted">Có thể trễ khoảng 15 phút.</p>

      {state === "on" ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => run(async () => ((await sendTestReminder()).sent > 0 ? "Đã gửi, thông báo sẽ hiện sau vài giây." : "Không gửi được. Tắt rồi bật lại thông báo."))}
            className="h-12 rounded-2xl bg-fill text-sm font-semibold active:opacity-80"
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
            className="h-12 rounded-2xl bg-fill text-sm font-semibold text-danger active:opacity-80"
          >
            Tắt trên máy này
          </button>
        </div>
      ) : null}

      <p role="status" className="text-sm text-muted empty:hidden">
        {message}
      </p>
    </SheetRow>
  );
}
