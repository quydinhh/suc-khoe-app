// Loads a file made by "Tải dữ liệu về máy" into a new database:
//   npm run db:restore -- suc-khoe-2026-12-24.json
// It makes the tables itself. A database that already holds data is refused, so nothing is ever overwritten.
import { readFileSync } from "node:fs";
import pg from "pg";
import { appliedMigrations, applyMigrations, knownMigrations } from "./migrations.mjs";

/** Where each list in the file belongs. src/lib/export.ts writes them. */
const TABLES = {
  checkins: "daily_checkins",
  strength: "exercise_logs",
  activities: "activities",
  plan: "plan_days",
  analyses: "analyses",
  planSettings: "plan_settings",
  reminderSettings: "reminder_settings",
  profile: "profile",
  weighIns: "weigh_ins",
};
const VERSIONS = [1, 2, 3, 4];
/** The version of the file that first had a list. Before it there was no table for it either. */
const SINCE = { profile: 4, weighIns: 4 };
// 0008_kg_per_side. Files of versions 1 and 2 do not say which migration they were made after; all of them fit this one.
const MIGRATION_BEFORE_VERSION_3 = 1798080539714;

const url = process.env.DATABASE_URL;
const path = process.argv[2];
if (!url || !path) {
  console.error("Usage: set DATABASE_URL, then npm run db:restore -- <file.json>");
  process.exit(1);
}

const file = JSON.parse(readFileSync(path, "utf8"));
if (file.app !== "suc-khoe" || !VERSIONS.includes(file.version)) {
  console.error("This is not a data file of this app, or it comes from a newer version.");
  process.exit(1);
}

const madeAfter = file.migration ?? MIGRATION_BEFORE_VERSION_3;
if (!knownMigrations().includes(madeAfter)) {
  console.error("This file was made by a newer version of the app. Get the latest code first.");
  process.exit(1);
}

const lists = Object.entries(TABLES).filter(([list]) => file.version >= (SINCE[list] ?? 1));
const column = (field) => field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toRow = (item) => Object.fromEntries(Object.entries(item).map(([field, value]) => [column(field), value]));

const client = new pg.Client({ connectionString: url });
await client.connect();
if ((await appliedMigrations(client)).some((applied) => applied > madeAfter)) {
  console.error("The tables in this database are newer than the file. Restore into a new database, without running db:migrate first.");
  process.exit(1);
}
// A migration can change what a number means, so the later ones have to run over the restored data.
await applyMigrations(url, madeAfter);
try {
  await client.query("begin");
  for (const [, table] of lists) {
    const { rowCount } = await client.query(`select 1 from ${table} limit 1`);
    if (rowCount > 0) throw new Error(`${table} already holds data. Restore into a new, empty database.`);
  }
  for (const [list, table] of lists) {
    const rows = file[list].map(toRow);
    if (rows.length > 0) {
      // Only the columns in the file, so ones added since then get their default.
      const columns = Object.keys(rows[0]).map((name) => pg.escapeIdentifier(name)).join(", ");
      await client.query(`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [
        JSON.stringify(rows),
      ]);
    }
    console.log(`${table}: ${rows.length}`);
  }
  // Without it, as in version 1, the app works the start out from the sessions.
  if (file.cycleStart) await client.query("insert into app_state (key, value) values ('cycle_anchor', $1)", [file.cycleStart]);
  await client.query("commit");
  console.log(`Restored the data of ${file.exportedAt}.`);
} catch (error) {
  console.error(`Nothing was restored. ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
if (!process.exitCode) await applyMigrations(url);
