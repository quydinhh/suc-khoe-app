import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER_HOURS, dueReminders, type DayStatus, type ReminderKind } from "./reminders";

const STATUS: DayStatus = {
  day: "2026-11-16",
  hour: 7,
  isSunday: false,
  checkedIn: false,
  session: "strength_a",
  busy: false,
  quiet: false,
  done: false,
  recorded: false,
  replaced: false,
  week: { done: 0, planned: 5, extra: 0 },
  backupDue: false,
};

const kinds = (status: Partial<DayStatus>, sent: ReminderKind[] = [], hours = DEFAULT_REMINDER_HOURS) =>
  dueReminders(hours, { ...STATUS, ...status }, new Set(sent)).map((reminder) => reminder.kind);

describe("dueReminders", () => {
  it("asks for the morning numbers until they are in", () => {
    expect(kinds({})).toEqual(["morning"]);
    expect(kinds({ checkedIn: true })).toEqual([]);
    expect(kinds({}, ["morning"])).toEqual([]);
  });

  it("catches up on a missed run for a few hours, not all day", () => {
    expect(kinds({ hour: 6 })).toEqual([]);
    expect(kinds({ hour: 9 })).toEqual(["morning"]);
    expect(kinds({ hour: 10 })).toEqual([]);
  });

  it("reminds of training only when there is some left", () => {
    expect(kinds({ hour: 17 })).toEqual(["training"]);
    expect(kinds({ hour: 17, done: true })).toEqual([]);
    expect(kinds({ hour: 17, busy: true })).toEqual([]);
    expect(kinds({ hour: 17, session: "rest" })).toEqual([]);
  });

  it("leaves the owner alone while ill or away, except for the weekly look back", () => {
    expect([7, 17, 21].flatMap((hour) => kinds({ hour, quiet: true }))).toEqual([]);
    expect(kinds({ hour: 20, isSunday: true, quiet: true })).toEqual(kinds({ hour: 20, isSunday: true }).filter((kind) => kind === "weekly"));
  });

  it("checks in the evening on training days and rest days alike", () => {
    const evening = (status: Partial<DayStatus>) => dueReminders(DEFAULT_REMINDER_HOURS, { ...STATUS, hour: 21, ...status }, new Set())[0]?.title;
    expect(evening({})).toBe("Hôm nay bạn tập chưa?");
    expect(evening({ done: true })).toBe("Ghi lại Strength A");
    expect(evening({ done: true, session: "football" })).toBe("Gửi ảnh đá banh");
    expect(evening({ session: "football", replaced: true, checkedIn: true })).toBeUndefined();
    expect(evening({ session: "rest" })).toBe("Hôm nay chưa có số liệu");
    expect(evening({ session: "rest", checkedIn: true })).toBeUndefined();
  });

  it("adds the weekly summary on Sunday and respects reminders that are off", () => {
    expect(kinds({ hour: 21, isSunday: true, done: true, recorded: true, checkedIn: true })).toEqual(["weekly"]);
    expect(kinds({}, [], { morningHour: null, trainingHour: null, eveningHour: null })).toEqual([]);
  });

  it("asks for a copy of the data in the weekly summary, and only when one is due", () => {
    const sunday: DayStatus = { ...STATUS, hour: 21, isSunday: true, done: true, recorded: true, checkedIn: true };
    const [without] = dueReminders(DEFAULT_REMINDER_HOURS, sunday, new Set());
    const [withCopy] = dueReminders(DEFAULT_REMINDER_HOURS, { ...sunday, backupDue: true }, new Set());
    expect(without.body).not.toContain("tải dữ liệu");
    expect(without.body).toContain("0/5 buổi. ");
    expect(withCopy.body).toContain("tải dữ liệu");
    const [withExtra] = dueReminders(DEFAULT_REMINDER_HOURS, { ...sunday, week: { done: 3, planned: 5, extra: 1 } }, new Set());
    expect(withExtra.body).toContain("3/5 buổi, thêm 1 buổi ngoài lịch. ");
  });
});
