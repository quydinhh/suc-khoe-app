import "server-only";
import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_SECRET_KEY, ensureState } from "@/lib/app-state";
import { env } from "@/lib/env";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 90;
const SUBJECT = "owner";

let keyPromise: Promise<Uint8Array> | undefined;

/**
 * The signing key. SESSION_SECRET wins when it is set; otherwise the app makes
 * a key on first use and keeps it in the database, so every serverless
 * instance signs with the same one. Loaded once per instance.
 */
function key(): Promise<Uint8Array> {
  keyPromise ??= loadKey().catch((error: unknown) => {
    keyPromise = undefined; // let the next request retry
    throw error;
  });
  return keyPromise;
}

async function loadKey(): Promise<Uint8Array> {
  const secret =
    env().SESSION_SECRET ?? (await ensureState(SESSION_SECRET_KEY, () => randomBytes(48).toString("base64url")));
  return new TextEncoder().encode(secret);
}

export async function signSession(expiresAt: Date): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(SUBJECT)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(await key());
}

/** True when `token` is a session this server signed and it has not expired. */
export async function isValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, await key(), { algorithms: ["HS256"] });
    return payload.sub === SUBJECT;
  } catch {
    return false;
  }
}

export async function createSession(): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const token = await signSession(expiresAt);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    // Browsers treat http://localhost as secure, so this also works in dev.
    secure: true,
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
