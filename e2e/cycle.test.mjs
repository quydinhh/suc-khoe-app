// The review of a finished training cycle: when it shows, what it says and how to get back to it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

let app, page;
/** Days since this week's Monday. */
const weekday = (new Date(day()).getUTCDay() + 6) % 7;
/** Weekday `i` of the week `ago` weeks back. */
const inWeek = (ago, i) => day(-weekday - ago * 7 + i);

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

const main = () => page.locator("main:visible").first();
const text = async () => (await main().innerText()).replace(/\s+/g, " ");
const startedWeeksAgo = (weeks) =>
  app.sql("insert into app_state (key, value) values ('cycle_anchor', $1) on conflict (key) do update set value = $1", [inWeek(weeks, 0)]);

/** The four building weeks that ended `ago` weeks back: squats going up, curls staying put, one of eight sessions missed. */
async function buildUp(ago, { squat, sleep }) {
  for (let week = 0; week < 4; week += 1) {
    const at = (i) => inWeek(ago + 3 - week, i);
    for (const [i, session] of ["strength_a", "football"].entries())
      await app.sql("insert into plan_days (day, session, football, done) values ($1, $2, $3, $4) on conflict (day) do update set session = $2, football = $3, done = $4", [at(i), session, i === 1, !(week === 2 && i === 1)]);
    for (const [exercise, kg] of [["back-squat", squat + week * 5], ["dumbbell-curl", 10]])
      await app.sql("insert into exercise_logs (day, exercise, session, sets, rir) values ($1, $2, 'strength_a', $3, 2)", [at(0), exercise, JSON.stringify([{ kg, amount: 8, at: null }])]);
    for (let i = 0; i < 7; i += 1) await app.sql("insert into daily_checkins (day, readiness, sleep_minutes) values ($1, 80, $2)", [at(i), sleep + (i % 2 ? 10 : -10)]);
  }
}

test("nothing is summed up before the first cycle has built up", async () => {
  await app.open(page, "/progress/training");
  assert.doesNotMatch(await text(), /Tổng kết chu kỳ/);
  await app.open(page, "/progress/cycle?n=1");
  assert.match(await text(), /Không có trang này/i);
});

test("the light week opens with what the cycle brought", async () => {
  await app.sql("update app_credentials set created_at = now() - interval '100 days'");
  await buildUp(1, { squat: 60, sleep: 380 });
  await startedWeeksAgo(4);
  await app.open(page, "/plan");
  await main().getByRole("link", { name: "Xem tổng kết chu kỳ 1" }).click();
  await main().getByText("Mức tạ tăng nhiều nhất").waitFor();
  const shown = await text();
  assert.match(shown, /Chu kỳ sau: ngủ từ 7 giờ mỗi đêm\. Đã tập 7\/8 buổi/);
  assert.match(shown, /Barbell Back Squat 60 → 75 kg Chưa tăng Dumbbell Biceps Curl 10 kg × 8 lần/);
  assert.doesNotMatch(shown, /chu kỳ trước/);
});

test("the next one compares with it", async () => {
  await buildUp(6, { squat: 45, sleep: 450 });
  await startedWeeksAgo(9);
  await app.open(page, "/progress/training");
  assert.match(await text(), /Tổng kết chu kỳ 2 .*Giấc ngủ đêm 6 giờ 19 phút Giảm 1 giờ 10 phút so với chu kỳ trước/);
});

test("an older cycle can still be opened", async () => {
  await main().getByRole("link", { name: "Xem chu kỳ 1" }).click();
  await main().getByRole("heading", { name: "Tổng kết chu kỳ 1", level: 1 }).waitFor();
  assert.match(await text(), /Giấc ngủ đêm 7 giờ 29 phút Mức tạ/);
  assert.equal(await page.locator('nav a[aria-current="page"]').last().innerText(), "Tiến bộ");
});

test("after the light week it folds into one line", async () => {
  await startedWeeksAgo(5);
  await app.open(page, "/progress/training");
  assert.equal(await main().getByText("Mức tạ tăng nhiều nhất").isVisible(), false);
  await main().getByText("Tổng kết chu kỳ 1").click();
  await main().getByText("Mức tạ tăng nhiều nhất").waitFor();
  assert.deepEqual(app.pageErrors, []);
});
