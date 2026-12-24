// Matches and runs: entering, correcting, moving and deleting them.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

const TODAY = day();
const YESTERDAY = day(-1);
let app, page;

const activities = () => app.sql("select day::text, session, duration_minutes from activities order by day, session");
const planned = (date) => app.sql("select session, done from plan_days where day = $1", [date]);

async function openForm(date) {
  await app.open(page, `/activity?day=${date}&session=football`);
}

/** Fills the fields by name and saves. */
async function save(values) {
  for (const [name, value] of Object.entries(values)) await page.locator(`input[name="${name}"]`).fill(value);
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.sql("update plan_days set session = 'rest', football = false, manual = true where day >= $1", [YESTERDAY]);
});
after(() => app?.close());

test("a number with a thousands point is read the Vietnamese way", async () => {
  await openForm(TODAY);
  await save({ startTime: "18:00", durationMinutes: "70", calories: "1.240" });
  await page.waitForURL(/workouts\/football/);
  assert.equal(await app.sql("select calories from activities"), "1240");
  assert.equal(await planned(TODAY), "football true");
});

test("a second match on the same day asks before it replaces the first", async () => {
  await openForm(YESTERDAY);
  await save({ startTime: "19:00", durationMinutes: "50" });
  await page.waitForURL(/workouts\/football/);

  await openForm(YESTERDAY);
  await save({ day: TODAY });
  await page.getByRole("alert").filter({ hasText: "70 phút lúc 18:00" }).waitFor();
  assert.equal(await activities(), `${YESTERDAY} football 50\n${TODAY} football 70`);

  await page.getByRole("button", { name: "Vẫn lưu" }).click();
  await page.waitForURL(new RegExp(`day=${TODAY}`));
  assert.equal(await activities(), `${TODAY} football 50`);
});

test("deleting takes two taps and takes the match off the plan", async () => {
  await openForm(TODAY);
  await page.getByRole("button", { name: "Xóa buổi này" }).click();
  await page.waitForTimeout(500);
  assert.equal(await activities(), `${TODAY} football 50`);

  await page.getByRole("button", { name: "Chạm lần nữa để xóa" }).click();
  await page.waitForURL(/workouts\/football/);
  assert.equal(await activities(), "");
  assert.match(await planned(TODAY), /false$/);
  assert.deepEqual(app.pageErrors, []);
});
