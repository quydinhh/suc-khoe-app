import "server-only";
import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_SECRET_KEY, SESSION_VERSION_KEY, ensureState, raiseState, readState, type Writer } from "@/lib/app-state";
import { env } from "@/lib/env";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 90;
/** Someone who uses the app at least once in this last stretch never has to sign in again. */
const RENEW_LAST_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const SUBJECT = "owner";
/** Also what tokens from before sessions had a version count as. */
const FIRST_VERSION = 1;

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

/** Tokens carry the version they were signed under. Raising it ends all of them at once. */
async function currentVersion(): Promise<number> {
  return Number((await readState(SESSION_VERSION_KEY)) ?? FIRST_VERSION);
}

/** Signs out every device, this one included. */
export async function endAllSessions(executor?: Writer): Promise<void> {
  await raiseState(SESSION_VERSION_KEY, FIRST_VERSION, executor);
}

async function sessionCookie(version: number) {
  const expires = new Date(Date.now() + SESSION_DAYS * DAY_MS);
  const value = await new SignJWT({ version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(SUBJECT)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(await key());
  // Browsers treat http://localhost as secure, so this also works in dev.
  return { name: SESSION_COOKIE, value, httpOnly: true, secure: true, sameSite: "lax", expires, path: "/" } as const;
}

/** What is in a token this server signed and that has not expired, otherwise null. */
async function read(token: string | undefined): Promise<{ version: number; expiresAt: number } | null> {
  if (!token) return null;
  // Outside the try: a database that does not answer is an error, not a visitor who is signed out.
  const secret = await key();
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (payload.sub !== SUBJECT) return null;
    return { version: typeof payload.version === "number" ? payload.version : FIRST_VERSION, expiresAt: (payload.exp ?? 0) * 1000 };
  } catch {
    return null;
  }
}

/** Good enough for a redirect, and needs no query: the session may have been ended since. */
export async function isSignedToken(token: string | undefined): Promise<boolean> {
  return (await read(token)) !== null;
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const session = await read(token);
  return session !== null && session.version === (await currentVersion());
}

/** A cookie for another full term when the current one is about to run out, otherwise null. */
export async function renewedCookie(token: string | undefined) {
  const session = await read(token);
  if (!session || session.expiresAt - Date.now() > RENEW_LAST_DAYS * DAY_MS) return null;
  if (session.version !== (await currentVersion())) return null;
  // The version that was just checked, not a newer one: signing out everywhere at this moment has to end this one too.
  return sessionCookie(session.version);
}

export async function createSession(): Promise<void> {
  const cookie = await sessionCookie(await currentVersion());
  (await cookies()).set(cookie);
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
