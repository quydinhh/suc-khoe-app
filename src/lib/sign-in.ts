import "server-only";
import { db } from "@/db";
import { appCredentials } from "@/db/schema";
import { verifyPassword } from "@/lib/password";
import { hitRateLimit, resetRateLimit } from "@/lib/rate-limit-store";
import { clientAddress } from "@/lib/request";
import { createSession } from "@/lib/session";

const WINDOW_MS = 15 * 60 * 1000;
// Per address, plus a global cap in case the forwarded address is spoofed.
const PER_ADDRESS_LIMIT = 5;
const OVERALL_LIMIT = 200;

export async function throttle(scope: string): Promise<{ key: string; error?: string }> {
  const key = `${scope}:${await clientAddress()}`;
  const local = await hitRateLimit(key, PER_ADDRESS_LIMIT, WINDOW_MS);
  // An address that is already blocked must not use up what is left for everyone else.
  const result = local.allowed ? await hitRateLimit(scope, OVERALL_LIMIT, WINDOW_MS) : local;
  if (result.allowed) return { key };
  return { key, error: `Thử quá nhiều lần. Hãy thử lại sau ${Math.ceil(result.retryAfterSec / 60)} phút.` };
}

/** Starts a session on this device when the password is right, otherwise says what is wrong. */
export async function signIn(password: string): Promise<{ error?: string }> {
  const { key, error } = await throttle("login");
  if (error) return { error };
  if (!password) return { error: "Hãy nhập mật khẩu." };

  const [credential] = await db().select().from(appCredentials).limit(1);
  if (!credential) return { error: "App chưa được thiết lập. Hãy mở trang /setup." };
  if (!(await verifyPassword(password, credential.passwordHash))) return { error: "Mật khẩu không đúng." };

  await resetRateLimit(key);
  await createSession();
  return {};
}
