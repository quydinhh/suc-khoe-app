// The owner's own copy: taking it, being reminded of it, and loading it into an empty database.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { day, runScript, startApp } from "./app.mjs";

const RESTORE = "scripts/restore.mjs";
const TABLES = "daily_checkins, exercise_logs, activities, plan_days, analyses, plan_settings, reminder_settings";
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

const emptyDatabase = async () => {
  await app.sql(`truncate ${TABLES}`);
  await app.sql("delete from app_state where key = 'cycle_anchor'");
};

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
  // Decides on the start of the cycle.
  await app.open(page, "/plan");
});
after(async () => {
  rmSync(folder, { recursive: true });
  await app?.close();
});

test("the progress page offers a copy until one is taken", async () => {
  await app.open(page, "/progress");
  await page.getByRole("heading", { name: "Bản sao dữ liệu" }).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tải dữ liệu về máy" }).click()]);
  assert.equal(JSON.parse(readFileSync(await download.path(), "utf8")).version, 2);
  await page.getByRole("heading", { name: "Bản sao dữ liệu" }).waitFor({ state: "detached" });

  await app.sql("update app_state set value = $1 where key = 'exported_on'", [day(-7)]);
  await app.open(page, "/progress");
  await page.getByText("Lần cuối").waitFor();
});

test("a copy loaded into an empty database gives the same data back", async () => {
  const file = await exported();
  assert.equal(file.cycleStart, await app.sql("select value from app_state where key = 'cycle_anchor'"));
  assert.ok(file.plan.length > 0);

  await emptyDatabase();
  const { code, printed } = await runScript(RESTORE, write("copy.json", file));
  assert.equal(code, 0, printed);
  assert.deepEqual(await exported(), file);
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
  await emptyDatabase();
  const bad = { ...file, activities: [{ ...file.activities[0], effort: 99 }] };
  const { code } = await runScript(RESTORE, write("bad.json", bad));
  assert.equal(code, 1);
  assert.equal(await app.sql("select count(*) from exercise_logs"), "0");
});

test("a copy from before the cycle start was in it still loads", async () => {
  const { cycleStart, ...file } = JSON.parse(readFileSync(join(folder, "copy.json"), "utf8"));
  const { code, printed } = await runScript(RESTORE, write("old.json", { ...file, version: 1 }));
  assert.equal(code, 0, printed);

  await app.open(page, "/plan");
  assert.equal(await app.sql("select value from app_state where key = 'cycle_anchor'"), cycleStart);
  assert.deepEqual(app.pageErrors, []);
});
