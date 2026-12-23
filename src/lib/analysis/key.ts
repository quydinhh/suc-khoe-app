import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appState } from "@/db/schema";
import { clearState } from "@/lib/app-state";

/** Only the hash is stored, so the key can be shown once and never read back. */
const KEY_HASH = "analysis_key_hash";

const hash = (key: string) => createHash("sha256").update(key).digest();

/** Makes a key for /api/coach. The previous one stops working. */
export async function createAnalysisKey(): Promise<string> {
  const key = `suckhoe_${randomBytes(32).toString("base64url")}`;
  const value = hash(key).toString("hex");
  await db()
    .insert(appState)
    .values({ key: KEY_HASH, value })
    .onConflictDoUpdate({ target: appState.key, set: { value, updatedAt: sql`now()` } });
  return key;
}

export async function hasAnalysisKey(): Promise<boolean> {
  return (await storedHash()) !== null;
}

export async function removeAnalysisKey(): Promise<void> {
  await clearState(KEY_HASH);
}

/** Whether the request carries the key as `Authorization: Bearer <key>`. */
export async function hasValidKey(request: Request): Promise<boolean> {
  const key = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!key) return false;
  const stored = await storedHash();
  return stored !== null && timingSafeEqual(hash(key), stored);
}

async function storedHash(): Promise<Buffer | null> {
  const [row] = await db().select({ value: appState.value }).from(appState).where(eq(appState.key, KEY_HASH));
  return row ? Buffer.from(row.value, "hex") : null;
}
