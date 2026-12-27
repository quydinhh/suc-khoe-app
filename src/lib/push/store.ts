import "server-only";
import { eq, sql } from "drizzle-orm";
import webpush from "web-push";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions, reminderSettings, sentReminders } from "@/db/schema";
import { ensureState } from "@/lib/app-state";
import { isBackupDue } from "@/lib/backup";
import { getCheckin, getIllness, hasWatchNumbers, isIll } from "@/lib/checkins";
import { addDays, weekdayIndex, weekStart } from "@/lib/dates";
import { lastExportDay } from "@/lib/export";
import { isStrength } from "@/lib/plan/sessions";
import { isLongBreak } from "@/lib/plan/days-off";
import { getWeek, listPlanDays } from "@/lib/plan/week";
import { now } from "@/lib/today";
import { listActivities, listLogsOn, listLogsSince } from "@/lib/training-log";
import { weekStats } from "@/lib/training/coach";
import { isReplaced } from "@/lib/training/results";
import { DEFAULT_REMINDER_HOURS, dueReminders, type PushMessage, type ReminderHours } from "./reminders";

const VAPID_KEYS = "vapid_keys";
const vapidSchema = z.object({ publicKey: z.string(), privateKey: z.string() });

/** The app's own key pair for signing pushes, made on first use like the session key. */
async function vapidKeys() {
  return vapidSchema.parse(JSON.parse(await ensureState(VAPID_KEYS, () => JSON.stringify(webpush.generateVAPIDKeys()))));
}

export async function vapidPublicKey(): Promise<string> {
  return (await vapidKeys()).publicKey;
}

/** Contact address push services ask for: the site itself on Vercel, otherwise the source code. */
function contactUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://github.com/quydinhh/suc-khoe-app";
}

export async function getReminderHours(): Promise<ReminderHours> {
  const [row] = await db().select().from(reminderSettings).limit(1);
  return row ? { morningHour: row.morningHour, trainingHour: row.trainingHour, eveningHour: row.eveningHour } : DEFAULT_REMINDER_HOURS;
}

export async function saveReminderHours(hours: ReminderHours): Promise<void> {
  await db()
    .insert(reminderSettings)
    .values({ id: 1, ...hours })
    .onConflictDoUpdate({ target: reminderSettings.id, set: { ...hours, updatedAt: sql`now()` } });
}

export type PushDevice = { endpoint: string; p256dh: string; auth: string };

export async function addDevice(device: PushDevice): Promise<void> {
  const { p256dh, auth } = device;
  await db().insert(pushSubscriptions).values(device).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh, auth } });
}

export async function removeDevice(endpoint: string): Promise<void> {
  await db().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
}

const TTL_SECONDS = 3 * 60 * 60;

/** Sends to every device and forgets the ones that no longer exist. Returns how many accepted it. */
export async function sendToDevices(message: PushMessage): Promise<number> {
  const devices = await db().select().from(pushSubscriptions);
  const { publicKey, privateKey } = await vapidKeys();
  const results = await Promise.all(
    devices.map(async ({ endpoint, p256dh, auth }) => {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), {
          vapidDetails: { subject: contactUrl(), publicKey, privateKey },
          TTL: TTL_SECONDS,
          urgency: "high",
          timeout: 10_000,
        });
        return true;
      } catch (error) {
        const status = error instanceof webpush.WebPushError ? error.statusCode : null;
        if (status === 404 || status === 410) await removeDevice(endpoint);
        // The endpoint identifies the device, so only the outcome is logged.
        else console.error("Push failed", status ?? (error instanceof Error ? error.message : "unknown error"));
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

/** Sends whatever is due right now, each reminder at most once a day. */
export async function runReminders(): Promise<void> {
  const [device] = await db().select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions).limit(1);
  if (!device) return;

  const { day, time } = now();
  const week = await getWeek(weekStart(day), day);
  const plan = week?.days.find((row) => row.day === day);
  if (!week || !plan) return;

  const [hours, checkin, logs, weekLogs, weekWorkouts, lastExport, illness, around, sent] = await Promise.all([
    getReminderHours(),
    getCheckin(day),
    listLogsOn(day),
    listLogsSince(week.monday),
    listActivities(day, weekdayIndex(day)),
    lastExportDay(),
    getIllness(day),
    listPlanDays(addDays(day, -2), addDays(day, 2)),
    db().select({ kind: sentReminders.kind }).from(sentReminders).where(eq(sentReminders.day, day)),
  ]);
  const { done, planned, extra } = weekStats(week.days, weekLogs, weekWorkouts);

  const reminders = dueReminders(
    hours,
    {
      day,
      hour: Number(time.slice(0, 2)),
      isSunday: weekdayIndex(day) === 6,
      checkedIn: hasWatchNumbers(checkin),
      session: plan.session,
      busy: plan.busy,
      quiet: isIll(illness) || isLongBreak(day, around),
      done: plan.done,
      recorded: isStrength(plan.session) ? logs.length > 0 : plan.session === "zone2" || weekWorkouts.some((workout) => workout.day === day),
      replaced: isReplaced(plan, weekWorkouts),
      week: { done, planned, extra },
      backupDue: isBackupDue(lastExport, day),
    },
    new Set(sent.map((row) => row.kind)),
  );

  for (const { kind, ...message } of reminders) {
    // Claiming the reminder first keeps two overlapping runs from both sending it.
    const claimed = await db().insert(sentReminders).values({ day, kind }).onConflictDoNothing().returning();
    if (claimed.length === 0) continue;
    if ((await sendToDevices(message)) === 0) {
      await db().delete(sentReminders).where(sql`${sentReminders.day} = ${day} and ${sentReminders.kind} = ${kind}`);
    }
  }
}
