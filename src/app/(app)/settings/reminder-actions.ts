"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/dal";
import { FIRST_REMINDER_HOUR, LAST_REMINDER_HOUR, type ReminderHours } from "@/lib/push/reminders";
import { addDevice, removeDevice, saveReminderHours, sendToDevices, vapidPublicKey } from "@/lib/push/store";

/** The server calls whatever endpoint it is given, so only the browsers' own push services are accepted. */
const PUSH_HOSTS = ["push.apple.com", "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com"];

function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port } = new URL(value);
  return protocol === "https:" && port === "" && PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

const deviceSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function getPushKey(): Promise<string> {
  await requireOwner();
  return vapidPublicKey();
}

/** `device` is a browser's PushSubscription as JSON. */
export async function enableDevice(device: unknown): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = deviceSchema.safeParse(device);
  if (!parsed.success) return { ok: false };
  await addDevice({ endpoint: parsed.data.endpoint, ...parsed.data.keys });
  return { ok: true };
}

export async function disableDevice(endpoint: string): Promise<void> {
  await requireOwner();
  if (typeof endpoint === "string") await removeDevice(endpoint);
}

export async function sendTestReminder(): Promise<{ sent: number }> {
  await requireOwner();
  return {
    sent: await sendToDevices({ title: "Thông báo đã bật", body: "App sẽ nhắc bạn nhập số liệu và tập đúng giờ đã chọn.", url: "/" }),
  };
}

const hour = z.union([z.literal("").transform(() => null), z.coerce.number().int().min(FIRST_REMINDER_HOUR).max(LAST_REMINDER_HOUR)]);
const hoursSchema = z.object({ morningHour: hour, trainingHour: hour, eveningHour: hour });

export async function saveHours(hours: Record<keyof ReminderHours, string>): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = hoursSchema.safeParse(hours);
  if (!parsed.success) return { ok: false };
  await saveReminderHours(parsed.data);
  revalidatePath("/settings");
  return { ok: true };
}
