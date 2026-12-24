import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgTransactionConfig } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { env } from "@/lib/env";
import { quietQueryErrors } from "./quiet-errors";
import * as schema from "./schema";

type Database = ReturnType<typeof createDb>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Transaction;

/** Long enough for Neon to wake up, short enough that a screen says so when the database is gone. */
const CONNECT_TIMEOUT_MS = 10_000;
/** Kept by this side: Neon's pooler refuses `statement_timeout` when connecting. */
const QUERY_TIMEOUT_MS = 15_000;

quietQueryErrors();

function createDb() {
  const pool = new Pool({
    connectionString: env().DATABASE_URL,
    // Small pool: one user, and Neon's pooled endpoint multiplexes anyway.
    max: 5,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  });
  // Neon closes idle connections when it goes to sleep. The pool has already let go of this one.
  pool.on("error", (error) => console.warn("An idle database connection closed:", error.message));
  return drizzle({ client: pool, schema });
}

// Reuse the pool across dev hot reloads instead of leaking one per reload.
const globalForDb = globalThis as unknown as { __db?: Database };

/** Lazily created so importing this module never needs DATABASE_URL at build time. */
export function db(): Database {
  globalForDb.__db ??= createDb();
  return globalForDb.__db;
}

/**
 * Runs `work` as one transaction. Use this instead of `db().transaction`, which
 * hands a connection that is still stuck on a query back to the pool, where it
 * would fail the next request as well. Here a failed one is closed.
 */
export async function inTransaction<Result>(work: (tx: Transaction) => Promise<Result>, config?: PgTransactionConfig): Promise<Result> {
  const client = await db().$client.connect();
  let failure: unknown;
  try {
    return await drizzle({ client, schema }).transaction(work, config);
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    client.release(failure !== undefined);
  }
}
