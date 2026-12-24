import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appState } from "@/db/schema";

export const SESSION_SECRET_KEY = "session_secret";
export const SESSION_VERSION_KEY = "session_version";
/** Written by scripts/migrate.mjs on every deploy while the app has no password. */
export const SETUP_DEADLINE_KEY = "setup_open_until";
/** The Monday the training cycles count from. */
export const CYCLE_ANCHOR_KEY = "cycle_anchor";

export type Writer = Pick<ReturnType<typeof db>, "insert">;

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

export async function writeState(key: string, value: string, executor: Writer = db()): Promise<void> {
  await executor.insert(appState).values({ key, value }).onConflictDoUpdate({ target: appState.key, set: { value, updatedAt: sql`now()` } });
}

/** Adds one to a number that counts as `first` while it is missing. */
export async function raiseState(key: string, first: number, executor: Writer = db()): Promise<void> {
  await executor
    .insert(appState)
    .values({ key, value: String(first + 1) })
    .onConflictDoUpdate({ target: appState.key, set: { value: sql`(${appState.value}::int + 1)::text`, updatedAt: sql`now()` } });
}

export async function clearState(key: string): Promise<void> {
  await db().delete(appState).where(eq(appState.key, key));
}
