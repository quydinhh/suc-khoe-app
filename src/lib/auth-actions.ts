"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, inTransaction } from "@/db";
import { appCredentials } from "@/db/schema";
import { SETUP_DEADLINE_KEY, clearState } from "@/lib/app-state";
import { requireOwner } from "@/lib/dal";
import { env } from "@/lib/env";
import { hashPassword, safeEqual, verifyPassword } from "@/lib/password";
import { hitRateLimit, resetRateLimit } from "@/lib/rate-limit-store";
import { clientAddress } from "@/lib/request";
import { SESSION_COOKIE, createSession, deleteSession, endAllSessions, isValidSession } from "@/lib/session";
import { SETUP_CLOSED_MESSAGE, SETUP_DONE_MESSAGE, setupStatus } from "@/lib/setup";

export type AuthFormState = { error?: string };
export type ChangePasswordState = AuthFormState & { changed?: boolean };

const MIN_PASSWORD_LENGTH = 10;
const WINDOW_MS = 15 * 60 * 1000;
// Per address, plus a global cap in case the forwarded address is spoofed.
const PER_ADDRESS_LIMIT = 5;
const OVERALL_LIMIT = 200;

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function throttle(scope: string): Promise<{ key: string; error?: string }> {
  const key = `${scope}:${await clientAddress()}`;
  const local = await hitRateLimit(key, PER_ADDRESS_LIMIT, WINDOW_MS);
  // An address that is already blocked must not use up what is left for everyone else.
  const result = local.allowed ? await hitRateLimit(scope, OVERALL_LIMIT, WINDOW_MS) : local;
  if (result.allowed) return { key };
  return { key, error: `Thử quá nhiều lần. Hãy thử lại sau ${Math.ceil(result.retryAfterSec / 60)} phút.` };
}

/** Reads a new password that was typed twice. */
function newPassword(formData: FormData): { password: string } | { error: string } {
  const password = field(formData, "password");
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.` };
  if (password !== field(formData, "confirm")) return { error: "Hai lần nhập mật khẩu không khớp." };
  return { password };
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { key, error } = await throttle("login");
  if (error) return { error };

  const password = field(formData, "password");
  if (!password) return { error: "Hãy nhập mật khẩu." };

  const [credential] = await db().select().from(appCredentials).limit(1);
  if (!credential) return { error: "App chưa được thiết lập. Hãy mở trang /setup." };

  if (!(await verifyPassword(password, credential.passwordHash))) {
    return { error: "Mật khẩu không đúng." };
  }

  await resetRateLimit(key);
  await createSession();
  redirect("/");
}

/**
 * One-time owner setup, allowed only while no password exists. With SETUP_TOKEN
 * the owner proves the deploy is theirs by typing it; without it, by setting
 * the password before the post-deploy deadline.
 */
export async function setup(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { key, error } = await throttle("setup");
  if (error) return { error };

  const status = await setupStatus();
  if (status === "done") return { error: SETUP_DONE_MESSAGE };
  if (status === "closed") return { error: SETUP_CLOSED_MESSAGE };
  if (status === "code" && !safeEqual(field(formData, "code").trim(), env().SETUP_TOKEN ?? "")) {
    return { error: "Mã thiết lập không đúng." };
  }

  const chosen = newPassword(formData);
  if ("error" in chosen) return chosen;

  // The singleton primary key makes this atomic: a second setup inserts nothing.
  const inserted = await db()
    .insert(appCredentials)
    .values({ id: 1, passwordHash: await hashPassword(chosen.password) })
    .onConflictDoNothing()
    .returning({ id: appCredentials.id });
  if (inserted.length === 0) return { error: SETUP_DONE_MESSAGE };

  await clearState(SETUP_DEADLINE_KEY);
  await resetRateLimit(key);
  await createSession();
  redirect("/");
}

/** Every device is signed out. This one gets a new session and stays signed in. */
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  await requireOwner();
  const chosen = newPassword(formData);
  if ("error" in chosen) return chosen;

  const { key, error } = await throttle("change-password");
  if (error) return { error };
  const [credential] = await db().select().from(appCredentials).limit(1);
  if (!credential || !(await verifyPassword(field(formData, "current"), credential.passwordHash))) {
    return { error: "Mật khẩu hiện tại không đúng." };
  }

  const passwordHash = await hashPassword(chosen.password);
  await inTransaction(async (tx) => {
    await tx.update(appCredentials).set({ passwordHash }).where(eq(appCredentials.id, credential.id));
    await endAllSessions(tx);
  });
  await resetRateLimit(key);
  await createSession();
  return { changed: true };
}

/** Ends the session on every device, so a cookie copied from one of them stops working too. */
export async function logout(): Promise<void> {
  // Anyone can call an action. Only the owner may sign the owner out.
  if (await isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) await endAllSessions();
  await deleteSession();
  redirect("/login");
}
