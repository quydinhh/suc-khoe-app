import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appState } from "@/db/schema";

export const SESSION_SECRET_KEY = "session_secret";
/** Written by scripts/migrate.mjs on every deploy while the app has no password. */
export const SETUP_DEADLINE_KEY = "setup_open_until";

/**
 * Returns the stored value for `key`, creating it from `make` when missing.
 * The insert ignores conflicts and the value is read back, so instances that
 * race on first use all end up with the same one.
 */
export async function ensureState(key: string, make: () => string): Promise<string> {
  const read = () => db().select({ value: appState.value }).from(appState).where(eq(appState.key, key));
  const [existing] = await read();
  if (existing) return existing.value;

  await db().insert(appState).values({ key, value: make() }).onConflictDoNothing();
  const [stored] = await read();
  if (!stored) throw new Error(`Could not store app state "${key}"`);
  return stored.value;
}

/** True while the first-run setup deadline is still ahead, by the database clock. */
export async function isSetupWindowOpen(): Promise<boolean> {
  const [row] = await db()
    .select({ open: sql<boolean>`${appState.value}::timestamptz > now()` })
    .from(appState)
    .where(eq(appState.key, SETUP_DEADLINE_KEY));
  return row?.open ?? false;
}

export async function readState(key: string, executor: Pick<ReturnType<typeof db>, "select"> = db()): Promise<string | null> {
  const [row] = await executor.select({ value: appState.value }).from(appState).where(eq(appState.key, key));
  return row?.value ?? null;
}

export async function writeState(key: string, value: string, executor: Pick<ReturnType<typeof db>, "insert"> = db()): Promise<void> {
  await executor.insert(appState).values({ key, value }).onConflictDoUpdate({ target: appState.key, set: { value } });
}

export async function clearState(key: string): Promise<void> {
  await db().delete(appState).where(eq(appState.key, key));
}
