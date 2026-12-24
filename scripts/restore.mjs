// Loads a file made by "Tải dữ liệu về máy" into an empty database:
//   npm run db:migrate
//   npm run db:restore -- suc-khoe-2026-12-24.json
// It refuses a database that already holds data, so it can never overwrite any.
import { readFileSync } from "node:fs";
import pg from "pg";

/** Where each list in the file belongs. src/lib/export.ts writes them. */
const TABLES = {
  checkins: "daily_checkins",
  strength: "exercise_logs",
  activities: "activities",
  plan: "plan_days",
  analyses: "analyses",
  planSettings: "plan_settings",
  reminderSettings: "reminder_settings",
};
const VERSIONS = [1, 2];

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

const column = (field) => field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toRow = (item) => Object.fromEntries(Object.entries(item).map(([field, value]) => [column(field), value]));

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  for (const table of Object.values(TABLES)) {
    const { rowCount } = await client.query(`select 1 from ${table} limit 1`);
    if (rowCount > 0) throw new Error(`${table} already holds data. Restore into a new, empty database.`);
  }
  for (const [list, table] of Object.entries(TABLES)) {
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
