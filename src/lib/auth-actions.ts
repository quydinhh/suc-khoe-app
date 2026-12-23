"use server";

import { redirect } from "next/navigation";
import { db } from "@/db";
import { appCredentials } from "@/db/schema";
import { env } from "@/lib/env";
import { hashPassword, safeEqual, verifyPassword } from "@/lib/password";
import { hitRateLimit, resetRateLimit } from "@/lib/rate-limit-store";
import { clientAddress } from "@/lib/request";
import { createSession, deleteSession } from "@/lib/session";

export type AuthFormState = { error?: string };

const MIN_PASSWORD_LENGTH = 10;
const WINDOW_MS = 15 * 60 * 1000;
// Per address, plus a global cap in case the forwarded address is spoofed.
const PER_ADDRESS_LIMIT = 5;
const OVERALL_LIMIT = 30;

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function throttle(scope: string): Promise<{ key: string; error?: string }> {
  const key = `${scope}:${await clientAddress()}`;
  const local = await hitRateLimit(key, PER_ADDRESS_LIMIT, WINDOW_MS);
  const global = await hitRateLimit(scope, OVERALL_LIMIT, WINDOW_MS);
  if (!local.allowed || !global.allowed) {
    const minutes = Math.ceil(Math.max(local.retryAfterSec, global.retryAfterSec) / 60);
    return { key, error: `Thử quá nhiều lần. Hãy thử lại sau ${minutes} phút.` };
  }
  return { key };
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

/** One-time owner setup: allowed only while no password exists, and only with the setup code. */
export async function setup(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { key, error } = await throttle("setup");
  if (error) return { error };

  const setupToken = env().SETUP_TOKEN;
  if (!setupToken) return { error: "Thiếu biến môi trường SETUP_TOKEN trên máy chủ." };

  if (!safeEqual(field(formData, "code").trim(), setupToken)) {
    return { error: "Mã thiết lập không đúng." };
  }

  const password = field(formData, "password");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.` };
  }
  if (password !== field(formData, "confirm")) {
    return { error: "Hai lần nhập mật khẩu không khớp." };
  }

  // The singleton primary key makes this atomic: a second setup inserts nothing.
  const inserted = await db()
    .insert(appCredentials)
    .values({ id: 1, passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning({ id: appCredentials.id });
  if (inserted.length === 0) {
    return { error: "App đã được thiết lập rồi. Hãy đăng nhập." };
  }

  await resetRateLimit(key);
  await createSession();
  redirect("/");
}

export async function logout(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
