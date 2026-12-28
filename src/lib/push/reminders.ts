import { isStrength, SESSION_LABEL, sessionInText, type Session } from "@/lib/plan/sessions";

export const REMINDER_KINDS = ["morning", "training", "evening", "weekly"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** Hour of the day per reminder. Null means off. The weekly summary comes with Sunday's evening reminder. */
export type ReminderHours = { morningHour: number | null; trainingHour: number | null; eveningHour: number | null };

export const DEFAULT_REMINDER_HOURS: ReminderHours = { morningHour: 7, trainingHour: 17, eveningHour: 21 };

/** The schedule in vercel.json runs every hour in this span. */
export const FIRST_REMINDER_HOUR = 5;
export const LAST_REMINDER_HOUR = 22;

export type PushMessage = { title: string; body: string; url: string };
export type Reminder = PushMessage & { kind: ReminderKind };

export type DayStatus = {
  day: string;
  /** Hour of the day right now. */
  hour: number;
  isSunday: boolean;
  checkedIn: boolean;
  session: Session;
  busy: boolean;
  /** Ill, or away for several days: nothing to ask for. */
  quiet: boolean;
  done: boolean;
  /** Sets were logged or a workout picture was saved for today's session. */
  recorded: boolean;
  /** Another match or run was recorded in place of today's. */
  replaced: boolean;
  /** `extra` counts sessions recorded beside the plan. */
  week: { done: number; planned: number; extra: number };
  backupDue: boolean;
};

/** A run of the schedule can be missed, so a reminder stays due for a while. After that it would only confuse. */
const GRACE_HOURS = 3;

/** Reminders to send now. Something already done is never asked for. Pure. */
export function dueReminders(hours: ReminderHours, status: DayStatus, sent: ReadonlySet<ReminderKind>): Reminder[] {
  const isDue = (kind: ReminderKind, hour: number | null) =>
    hour !== null && status.hour >= hour && status.hour < hour + GRACE_HOURS && !sent.has(kind) && (!status.quiet || kind === "weekly");

  const training = status.session !== "rest" && !status.busy;
  const label = SESSION_LABEL[status.session];
  const workout = `/workouts/${status.session}?day=${status.day}`;
  const reminders: Reminder[] = [];

  if (isDue("morning", hours.morningHour) && !status.checkedIn) {
    reminders.push({
      kind: "morning",
      title: "Số liệu sáng nay",
      body: "Chụp màn hình giấc ngủ và điểm sẵn sàng, rồi chọn ảnh trong app. App sẽ chỉnh buổi tập hôm nay theo số đó.",
      url: "/",
    });
  }

  if (isDue("training", hours.trainingHour) && training && !status.done) {
    reminders.push({
      kind: "training",
      title: `Hôm nay: ${label}`,
      body: isStrength(status.session) ? "Mức tạ đề xuất đã sẵn trong giáo án." : "Xem bài khởi động và mức nhịp tim cần giữ trước khi bắt đầu.",
      url: workout,
    });
  }

  if (isDue("evening", hours.eveningHour)) {
    const evening = eveningReminder();
    if (evening) reminders.push({ kind: "evening", ...evening });
  }

  if (status.isSunday && isDue("weekly", hours.eveningHour)) {
    reminders.push({
      kind: "weekly",
      title: "Tổng kết tuần",
      body: `Tuần này bạn tập ${status.week.done}/${status.week.planned} buổi${status.week.extra > 0 ? `, thêm ${status.week.extra} buổi ngoài lịch` : ""}. ${
        status.backupDue ? "Xem nhận xét và tải dữ liệu về máy để có bản sao." : "Xem nhận xét và mức cho tuần sau."
      }`,
      url: "/progress/training",
    });
  }
  return reminders;

  function eveningReminder(): PushMessage | null {
    const asks = training && !status.replaced;
    if (asks && !status.done) {
      return {
        title: "Hôm nay bạn tập chưa?",
        body: `${label} chưa được ghi. Tập rồi thì ghi lại, không tập thì báo nghỉ để app xếp lại lịch.`,
        url: "/",
      };
    }
    if (asks && !status.recorded) {
      return isStrength(status.session)
        ? { title: `Ghi lại ${label}`, body: "Buổi tập chưa có số kí và số lần. Ghi lại để buổi sau app đề xuất đúng.", url: workout }
        : { title: `Gửi ảnh ${sessionInText(status.session)}`, body: "Mở Huawei Health, chia sẻ buổi tập thành ảnh rồi chọn ảnh đó trong app.", url: workout };
    }
    if (!status.checkedIn) {
      return {
        title: "Hôm nay chưa có số liệu",
        body: "Chọn ảnh giấc ngủ để app biết bạn hồi phục tới đâu.",
        url: "/",
      };
    }
    return null;
  }
}
