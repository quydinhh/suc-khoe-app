import "server-only";
import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_SECRET_KEY, SESSION_VERSION_KEY, ensureState, raiseState, readState, type Writer } from "@/lib/app-state";
import { env } from "@/lib/env";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 90;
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

async function signSession(expiresAt: Date): Promise<string> {
  return new SignJWT({ version: await currentVersion() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(SUBJECT)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(await key());
}

/** The version of a token this server signed and that has not expired, otherwise null. */
async function versionOf(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  // Outside the try: a database that does not answer is an error, not a visitor who is signed out.
  const secret = await key();
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (payload.sub !== SUBJECT) return null;
    return typeof payload.version === "number" ? payload.version : FIRST_VERSION;
  } catch {
    return null;
  }
}

/** Good enough for a redirect, and needs no query: the session may have been ended since. */
export async function isSignedToken(token: string | undefined): Promise<boolean> {
  return (await versionOf(token)) !== null;
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const version = await versionOf(token);
  return version !== null && version === (await currentVersion());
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
