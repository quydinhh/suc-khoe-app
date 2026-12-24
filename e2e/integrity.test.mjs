// One action is saved whole or not at all, also when something fails or two things happen at once.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

const TODAY = day();
let app, page;

const planned = () => app.sql("select session, done, busy from plan_days where day = $1", [TODAY]);
const matches = () => app.sql("select count(*) from activities");
const sets = () => app.sql("select count(*) from exercise_logs");

/** Makes every write to `table` fail until the returned function is called. */
async function breakTable(table) {
  await app.sql("create or replace function fail_for_test() returns trigger language plpgsql as $$ begin raise exception 'broken for a test'; end $$");
  await app.sql(`create trigger broken before insert or update on ${table} for each row execute function fail_for_test()`);
  return () => app.sql(`drop trigger broken on ${table}`);
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

test("a change of the plan waits for the one before it", async () => {
  await app.sql("update plan_days set session = 'strength_a', football = false where day = $1", [TODAY]);
  await app.open(page, "/plan");
  const card = page.locator(`#day-${TODAY}`);
  await card.locator("summary", { hasText: "Đổi lịch" }).click();

  const release = await app.hold("select pg_advisory_xact_lock(7201)");
  await card.getByRole("button", { name: "Hôm nay tôi nghỉ" }).click();
  await page.waitForTimeout(1500);
  assert.match(await planned(), /false$/);

  await release();
  await card.getByRole("button", { name: "Bỏ báo nghỉ" }).waitFor();
  assert.match(await planned(), /true$/);
});

test("looking at the plan does not wait for a change", async () => {
  const release = await app.hold("select pg_advisory_xact_lock(7201)");
  await app.open(page, "/plan");
  await page.locator(`#day-${TODAY}`).waitFor();
  await release();
});

test("a match whose deletion fails halfway stays, with its mark on the plan", async () => {
  await app.sql("update plan_days set session = 'rest', football = false, busy = false, manual = true where day = $1", [TODAY]);
  await app.open(page, `/activity?day=${TODAY}&session=football`);
  await page.locator('input[name="durationMinutes"]').fill("60");
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.waitForURL(/workouts\/football/);
  assert.equal(await planned(), "football true false");

  const remove = async () => {
    await app.open(page, `/activity?day=${TODAY}&session=football`);
    await page.getByRole("button", { name: "Xóa buổi này" }).click();
    await page.getByRole("button", { name: "Chạm lần nữa để xóa" }).click();
  };
  const repair = await breakTable("plan_days");
  await remove();
  await page.waitForTimeout(1500);
  assert.equal(await matches(), "1");
  assert.equal(await planned(), "football true false");

  await repair();
  await remove();
  assert.equal(await eventually(matches, "0"), "0");
  assert.match(await planned(), /false false$/);
});

test("a set that fails halfway is sent again, together with its mark", async () => {
  await app.sql("update plan_days set session = 'strength_a', football = false, done = false, manual = true where day = $1", [TODAY]);
  await app.open(page, `/workouts/strength_a?day=${TODAY}`);
  const logger = page.locator('[data-logger="back-squat"]');
  const repair = await breakTable("plan_days");
  await logger.getByRole("textbox", { name: "Hiệp 1, số kí" }).fill("60");
  await logger.getByRole("textbox", { name: "Hiệp 1, số lần" }).fill("8");
  await logger.getByRole("button", { name: "Hiệp 1 xong" }).click();
  await logger.getByText("Đã cất trong máy").waitFor();
  assert.equal(await sets(), "0");

  await repair();
  await app.open(page, "/");
  assert.equal(await eventually(sets, "1"), "1");
  assert.equal(await planned(), "strength_a true false");
});

test("the server log says what failed without the numbers or the note", async () => {
  const repair = await breakTable("daily_checkins");
  await app.open(page, "/checkin");
  await page.fill('input[name="restingHr"]', "57");
  await page.fill('[name="note"]', "ghi chú riêng");
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.getByText("Chưa lưu được").first().waitFor();
  await repair();

  const log = app.serverLog();
  assert.match(log, /broken for a test/);
  assert.match(log, /daily_checkins/);
  assert.doesNotMatch(log, /ghi chú riêng|params/);
  assert.doesNotMatch(log, /\b57\b/);
});

test("a day long before the app is refused", async () => {
  await app.open(page, "/checkin");
  await page.fill('input[name="day"]', "1026-12-24");
  await page.fill('input[name="restingHr"]', "57");
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.locator('input[name="day"]:invalid').waitFor();
  assert.equal(await app.sql("select count(*) from daily_checkins"), "0");
});
