import "server-only";
import { db } from "@/db";
import { appCredentials } from "@/db/schema";
import { isSetupWindowOpen } from "@/lib/app-state";
import { dayInTimeZone } from "@/lib/dates";
import { env } from "@/lib/env";

/**
 * Where first-run setup stands:
 * - "done": a password exists, setup is over for good.
 * - "code": SETUP_TOKEN is set, so the owner must type it.
 * - "open" / "closed": no SETUP_TOKEN. Setup is open until a deadline that
 *   each deploy moves forward while the app has no password, then it closes.
 */
export type SetupStatus = "done" | "code" | "open" | "closed";

export async function setupStatus(): Promise<SetupStatus> {
  const [credential] = await db().select({ id: appCredentials.id }).from(appCredentials).limit(1);
  if (credential) return "done";
  if (env().SETUP_TOKEN) return "code";
  return (await isSetupWindowOpen()) ? "open" : "closed";
}

/** The day the owner started using the app. */
export async function setupDay(): Promise<string> {
  const [credential] = await db().select({ createdAt: appCredentials.createdAt }).from(appCredentials).limit(1);
  return dayInTimeZone(credential?.createdAt ?? new Date(), env().APP_TIMEZONE);
}

export const SETUP_DONE_MESSAGE = "App đã có mật khẩu rồi. Hãy đăng nhập.";
export const SETUP_CLOSED_MESSAGE =
  "Đã hết thời gian thiết lập. Trang này mở lại trong 60 phút sau mỗi lần deploy.";
