import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

type Database = ReturnType<typeof createDb>;

function createDb() {
  // Small pool: one user, and Neon's pooled endpoint multiplexes anyway.
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 5 });
  return drizzle({ client: pool, schema });
}

// Reuse the pool across dev hot reloads instead of leaking one per reload.
const globalForDb = globalThis as unknown as { __db?: Database };

/** Lazily created so importing this module never needs DATABASE_URL at build time. */
export function db(): Database {
  globalForDb.__db ??= createDb();
  return globalForDb.__db;
}
