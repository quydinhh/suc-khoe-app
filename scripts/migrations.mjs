// The migrations in ./drizzle, and applying them. Shared by migrate.mjs and restore.mjs.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const FOLDER = "./drizzle";
const JOURNAL = "meta/_journal.json";
// Drizzle does not lock, so two deploys at once could run a migration twice.
const MIGRATION_LOCK = 7200;

const readJournal = () => JSON.parse(readFileSync(join(FOLDER, JOURNAL), "utf8"));

/** A migration is known by the time it was made: Drizzle records that as `created_at`. */
export const knownMigrations = () => readJournal().entries.map((entry) => entry.when);

export async function appliedMigrations(client) {
  const { rows } = await client.query("select to_regclass('drizzle.__drizzle_migrations') is not null as found");
  if (!rows[0].found) return [];
  const applied = await client.query("select created_at from drizzle.__drizzle_migrations");
  return applied.rows.map((row) => Number(row.created_at));
}

/** Applies what is pending. With `last`, later migrations wait. */
export async function applyMigrations(url, last = Infinity) {
  const journal = readJournal();
  const entries = journal.entries.filter((entry) => entry.when <= last);
  // Drizzle always applies a whole folder, so stopping early takes a copy with a shorter list.
  const shortened = entries.length < journal.entries.length ? mkdtempSync(join(tmpdir(), "drizzle-")) : null;
  if (shortened) {
    cpSync(FOLDER, shortened, { recursive: true });
    writeFileSync(join(shortened, JOURNAL), JSON.stringify({ ...journal, entries }));
  }

  const pool = new pg.Pool({ connectionString: url, max: 1 });
  // Held in an open transaction of its own, which also works behind Neon's pooler.
  const lock = new pg.Client({ connectionString: url });
  await lock.connect();
  try {
    await lock.query("begin");
    await lock.query("select pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
    await migrate(drizzle({ client: pool }), { migrationsFolder: shortened ?? FOLDER });

    // Drizzle passes over a migration older than the last one applied, without a word.
    // More in the database than in the code is fine: that is the code after a rollback.
    const applied = new Set(await appliedMigrations(pool));
    const missed = entries.filter((entry) => !applied.has(entry.when)).map((entry) => entry.tag);
    if (missed.length > 0) throw new Error(`Not applied, because a newer migration ran before: ${missed.join(", ")}. Generate it again.`);
  } finally {
    await pool.end();
    await lock.end();
    if (shortened) rmSync(shortened, { recursive: true });
  }
}
