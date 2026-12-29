// The owner's own copy: taking it, being reminded of it, and loading it into an empty database.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { day, openSheet, runScript, runScriptIn, startApp } from "./app.mjs";

const RESTORE = "scripts/restore.mjs";
const MIGRATE = "scripts/migrate.mjs";
/** Left out of the copy on purpose: keys, notification addresses and counters. Of app_state only the start of the cycle is in it. */
const NOT_COPIED = ["app_credentials", "app_state", "push_subscriptions", "rate_limits", "sent_reminders"];
const folder = mkdtempSync(join(tmpdir(), "backup-"));
let app, page;

/** What the app hands out now, without the time it was made. */
async function exported() {
  const response = await page.request.get(`${app.base}/api/export`);
  const { exportedAt, ...file } = await response.json();
  assert.ok(exportedAt);
  return file;
}

function write(name, file) {
  const path = join(folder, name);
  writeFileSync(path, JSON.stringify({ ...file, exportedAt: "2026-12-24 10:00" }));
  return path;
}

/** Runs `restore` on a database without any tables, then puts the sign-in back so the app can show the result. */
async function inNewDatabase(restore) {
  for (const statement of [
    "create schema kept",
    "create table kept.credentials as table app_credentials",
    "create table kept.state as select * from app_state where key <> 'cycle_anchor'",
    "drop schema drizzle cascade",
    "drop schema public cascade",
    "create schema public",
  ])
    await app.sql(statement);
  const result = await restore();
  await runScript(MIGRATE);
  await app.sql("insert into app_credentials select * from kept.credentials");
  await app.sql("insert into app_state select * from kept.state on conflict (key) do update set value = excluded.value");
  await app.sql("drop schema kept cascade");
  return result;
}

/** The project's migrations plus one that is not in it, in a folder of its own. */
function withMigration(tag, when, statement) {
  const place = mkdtempSync(join(folder, "migrations-"));
  cpSync("drizzle", join(place, "drizzle"), { recursive: true });
  const list = join(place, "drizzle/meta/_journal.json");
  const journal = JSON.parse(readFileSync(list, "utf8"));
  journal.entries.push({ idx: journal.entries.length, version: "7", when, tag, breakpoints: true });
  writeFileSync(list, JSON.stringify(journal));
  writeFileSync(join(place, `drizzle/${tag}.sql`), statement);
  return place;
}

const weights = () => app.sql("select s->>'kg' from exercise_logs, jsonb_array_elements(sets) s");
const DOUBLE_KG = "update exercise_logs set sets = (select jsonb_agg(s || jsonb_build_object('kg', (s->>'kg')::numeric * 2)) from jsonb_array_elements(sets) s)";
const LATER = 4_000_000_000_000;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.sql(
    `insert into daily_checkins (day, sleep_minutes, bed_time, nap_minutes, feeling, note, source)
     values ($1, 431, '23:10', 45, 'tired', 'dòng 1' || chr(10) || '"dòng 2"', 'screenshot'), ($2, null, null, null, null, null, 'manual')`,
    [day(-1), day(-2)],
  );
  const sets = JSON.stringify([{ kg: 61.25, amount: 8, at: null }, { kg: 20, amount: 10, at: null, warmup: true }]);
  await app.sql("insert into exercise_logs (day, exercise, session, sets, rir) values ($1, 'back-squat', 'strength_a', $2, 2)", [day(-3), sets]);
  await app.sql("insert into activities (day, session, start_time, distance_km, calories, top_speed) values ($1, 'football', '19:05', 6.45, 1240, 24.5)", [day(-1)]);
  await app.sql("insert into analyses (day, session, headline, points) values ($1, 'rest', 'Ngủ sớm', $2)", [day(-1), JSON.stringify([{ tone: "act", text: "Ngủ trước 23:00" }])]);
  await app.sql("insert into plan_settings (default_football_days, default_coach_days, coach_day_mode) values ('{1,3}', '{0,2,4}', 'light')");
  await app.sql("insert into reminder_settings (morning_hour, evening_hour) values (7, 21)");
  await app.sql("insert into profile (name, birth_year, sex, height_cm, max_hr) values ('Minh', 1990, 'male', 180, 200)");
  await app.sql("insert into weigh_ins (day, kg) values ($1, 80.4), ($2, 81)", [day(-1), day(-9)]);
  // Decides on the start of the cycle.
  await app.open(page, "/plan");
});
after(async () => {
  rmSync(folder, { recursive: true });
  await app?.close();
});

test("the progress page offers a copy until one is taken", async () => {
  await app.open(page, "/progress/training");
  await page.getByRole("heading", { name: "Bản sao dữ liệu" }).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tải dữ liệu về máy" }).click()]);
  assert.equal(JSON.parse(readFileSync(await download.path(), "utf8")).version, 4);
  await page.getByRole("heading", { name: "Bản sao dữ liệu" }).waitFor({ state: "detached" });

  await app.sql("update app_state set value = $1 where key = 'exported_on'", [day(-7)]);
  await app.open(page, "/progress/training");
  await page.getByText("Lần cuối").waitFor();
});

test("a copy that was cut off on the way is not handed over", async () => {
  await page.route("**/api/export", (route) => route.fulfill({ contentType: "application/json", body: '{"app":"suc-khoe","checkins":[{"day":' }));
  await app.open(page, "/settings");
  await (await openSheet(page, "Dữ liệu của bạn")).getByRole("button", { name: "Tải dữ liệu về máy" }).click();
  await page.getByRole("alert").filter({ hasText: "Chưa tải được" }).waitFor();
  await page.unroute("**/api/export");
});

test("a copy loaded into a new database gives the same data back", async () => {
  const file = await exported();
  assert.equal(file.cycleStart, await app.sql("select value from app_state where key = 'cycle_anchor'"));
  assert.ok(file.plan.length > 0);

  const { code, printed } = await inNewDatabase(() => runScript(RESTORE, write("copy.json", file)));
  assert.equal(code, 0, printed);
  assert.deepEqual(await exported(), file);

  const tables = (await app.sql("select tablename from pg_tables where schemaname = 'public'")).split("\n");
  const copied = tables.filter((table) => printed.includes(`${table}: `));
  assert.deepEqual([...copied, ...NOT_COPIED].sort(), tables.sort(), "a new table belongs in the copy, or in NOT_COPIED");
});

test("a database that holds data is left alone", async () => {
  const file = await exported();
  await app.sql("delete from daily_checkins");
  const left = await exported();
  const { code, printed } = await runScript(RESTORE, write("again.json", file));
  assert.equal(code, 1);
  assert.match(printed, /already holds data/);
  assert.deepEqual(await exported(), left);
});

test("a copy with a bad number is refused whole", async () => {
  const file = await exported();
  const bad = { ...file, activities: [{ ...file.activities[0], effort: 99 }] };
  const { code } = await inNewDatabase(() => runScript(RESTORE, write("bad.json", bad)));
  assert.equal(code, 1);
  assert.equal(await app.sql("select count(*) from exercise_logs"), "0");
});

test("a copy from before it named its migration or the cycle start still loads", async () => {
  const { cycleStart, migration, profile, weighIns, ...file } = JSON.parse(readFileSync(join(folder, "copy.json"), "utf8"));
  assert.ok(migration && profile.length === 1 && weighIns.length === 2);
  const { code, printed } = await inNewDatabase(() => runScript(RESTORE, write("old.json", { ...file, version: 1 })));
  assert.equal(code, 0, printed);

  await app.open(page, "/plan");
  assert.equal(await app.sql("select value from app_state where key = 'cycle_anchor'"), cycleStart);
});

test("a copy from before the profile still loads", async () => {
  const { profile, weighIns, ...file } = JSON.parse(readFileSync(join(folder, "copy.json"), "utf8"));
  assert.ok(profile.length === 1 && weighIns.length === 2);
  const { entries } = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8"));
  const before = { ...file, version: 3, migration: entries.find(({ tag }) => tag === "0009_limits").when };
  const { code, printed } = await inNewDatabase(() => runScript(RESTORE, write("version3.json", before)));
  assert.equal(code, 0, printed);

  const { version, migration, planSettings } = await exported();
  const { exportedAt, ...old } = before;
  assert.ok(exportedAt);
  // Since then no day has a match by itself.
  const [{ updatedAt }] = planSettings;
  assert.deepEqual(await exported(), { ...old, version, migration, profile: [], weighIns: [], planSettings: [{ ...old.planSettings[0], defaultFootballDays: [], updatedAt }] });
});

test("numbers from before a migration that changes them are changed too, later ones are not", async () => {
  const later = withMigration("double_kg", LATER, DOUBLE_KG);
  const path = join(folder, "copy.json");
  let result = await inNewDatabase(async () => ({ ...(await runScriptIn(later, RESTORE, path)), kg: await weights() }));
  assert.equal(result.code, 0, result.printed);
  assert.equal(result.kg, "122.50\n40");

  const after = write("after.json", { ...JSON.parse(readFileSync(path, "utf8")), migration: LATER });
  result = await inNewDatabase(async () => ({ ...(await runScriptIn(later, RESTORE, after)), kg: await weights() }));
  assert.equal(result.code, 0, result.printed);
  assert.equal(result.kg, "61.25\n20");

  // The project itself does not know that migration.
  assert.match((await runScript(RESTORE, after)).printed, /newer version of the app/);
  // Tables that are already past it would keep the old numbers as they are.
  result = await inNewDatabase(async () => {
    await runScriptIn(later, MIGRATE);
    return runScriptIn(later, RESTORE, path);
  });
  assert.equal(result.code, 1);
  assert.match(result.printed, /newer than the file/);
});

test("a migration that would be passed over stops the deploy, going back to older code does not", async () => {
  const early = withMigration("made_earlier", 1_798_000_000_000, "create table made_earlier (id integer)");
  const passedOver = await runScriptIn(early, MIGRATE);
  assert.equal(passedOver.code, 1);
  assert.match(passedOver.printed, /Not applied.*made_earlier/);

  const later = withMigration("made_later", LATER, "create table made_later (id integer)");
  assert.equal((await runScriptIn(later, MIGRATE)).code, 0);
  assert.equal((await runScript(MIGRATE)).code, 0);
  assert.deepEqual(app.pageErrors, []);
});
