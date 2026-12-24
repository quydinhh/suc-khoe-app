// Applies pending SQL migrations from ./drizzle. Runs in the Vercel build step
// and locally via `npm run db:migrate`. Plain ESM so it needs no TS runner.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set; cannot run migrations.");
  process.exit(1);
}

// Without SETUP_TOKEN, first-run setup is open for this long after a deploy.
const SETUP_WINDOW_MINUTES = 60;

// Drizzle does not lock, so two deploys at once could run a migration twice.
const MIGRATION_LOCK = 7200;

const pool = new pg.Pool({ connectionString: url, max: 1 });
// Held in an open transaction of its own, which also works behind Neon's pooler.
const lock = new pg.Client({ connectionString: url });
await lock.connect();
try {
  await lock.query("begin");
  await lock.query("select pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
  await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
  console.log("Migrations applied.");

  // While the app has no password, each deploy moves the /setup deadline
  // forward. Once a password exists this writes nothing. The app reads the
  // value back as a timestamptz (see isSetupWindowOpen).
  const { rows } = await pool.query(
    `insert into app_state (key, value)
     select 'setup_open_until',
            to_char((now() + make_interval(mins => $1::int)) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
     where not exists (select 1 from app_credentials)
     on conflict (key) do update set value = excluded.value, updated_at = now()
     returning value`,
    [SETUP_WINDOW_MINUTES],
  );
  if (rows.length > 0) console.log(`No password yet: /setup is open until ${rows[0].value}.`);
} finally {
  await pool.end();
  await lock.end();
}
