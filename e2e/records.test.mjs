// What was recorded decides the plan, whatever its day was meant for.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

const TODAY = day();
const TOMORROW = day(1);
let app, page;

const planned = (date) => app.sql("select session, done from plan_days where day = $1", [date]);

/** Ticks off one set of the first exercise. */
async function lift(date, session) {
  await app.open(page, `/workouts/${session}?day=${date}`);
  const logger = page.locator("[data-logger]").first();
  await logger.getByRole("textbox", { name: "Hiệp 1, số kí" }).fill("60");
  await logger.getByRole("textbox", { name: "Hiệp 1, số lần" }).fill("8");
  await logger.getByRole("button", { name: "Xong hiệp 1" }).click();
  await logger.getByText("Đã lưu").waitFor();
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, `/plan?week=${day(7)}`);
  // Whatever weekday it is: nothing trained so far, a match today and strength B the day after.
  await app.sql("update plan_days set session = 'rest', football = false, manual = true where day < $1", [TODAY]);
  await app.sql("update plan_days set session = 'football', football = true, manual = false where day = $1", [TODAY]);
  await app.sql("update plan_days set session = 'strength_b', football = false, manual = false where day = $1", [TOMORROW]);
});
after(() => app?.close());

test("a lift on the day of a match counts and is not planned again the day after", async () => {
  await lift(TODAY, "strength_b");
  assert.equal(await planned(TODAY), "football false", "the match may still be played");
  assert.doesNotMatch(await planned(TOMORROW), /strength/);

  await app.open(page, "/");
  await page.locator("[data-extra]", { hasText: "Strength B" }).waitFor();
  await app.open(page, "/plan");
  await page.locator(`#day-${TODAY} [data-extra]`, { hasText: "Strength B" }).waitFor();
  await app.open(page, "/progress/training");
  await page.getByText("Thêm 1 buổi ngoài lịch").waitFor();
});

test("taking that match off leaves the lift as what was done", async () => {
  await app.open(page, "/plan");
  const card = page.locator(`#day-${TODAY}`);
  await card.locator("summary", { hasText: "Đổi lịch" }).click();
  await card.getByRole("button", { name: "Có trận đá banh" }).click();
  assert.equal(await eventually(() => planned(TODAY), "strength_b true"), "strength_b true");
});

test("the other strength session takes the day, and the one that was due moves", async () => {
  await app.sql("delete from exercise_logs");
  await app.sql("update plan_days set session = 'strength_a', manual = false, done = false where day = $1", [TODAY]);
  await lift(TODAY, "strength_b");
  assert.equal(await planned(TODAY), "strength_b true");
  const next = await app.sql("select session from plan_days where day > $1 and session like 'strength%' order by day limit 1", [TODAY]);
  assert.equal(next, "strength_a");
});

test("a session of last week counts when it is recorded late", async () => {
  // The day before this week's Monday, with a week of rest around it.
  const monday = await app.sql("select date_trunc('week', $1::date)::date::text", [TODAY]);
  await app.sql("insert into plan_days (day, session) select $1::date - n, 'rest' from generate_series(1, 7) n on conflict do nothing", [monday]);
  const sunday = await app.sql("select ($1::date - 1)::text", [monday]);
  await lift(sunday, "strength_a");
  assert.equal(await planned(sunday), "strength_a true");
});

test("an earlier week shows its own sessions, up to and including its Sunday", async () => {
  const monday = await app.sql("select (date_trunc('week', $1::date)::date - 35)::text", [TODAY]);
  const date = (offset) => app.sql("select ($1::date + $2::int)::text", [monday, offset]);
  const sunday = await date(6);
  await app.sql("insert into plan_days (day, session) select $1::date + n, case when n in (0, 6) then 'strength_a' else 'rest' end from generate_series(0, 6) n", [monday]);
  for (const [when, kg] of [[monday, 41], [sunday, 42]]) {
    const sets = JSON.stringify([{ kg, amount: 8, at: `${when}T11:00:00.000Z` }]);
    await app.sql("insert into exercise_logs (day, exercise, session, sets) values ($1, 'back-squat', 'strength_a', $2)", [when, sets]);
  }

  await app.open(page, `/plan?week=${monday}`);
  const result = (when) => page.locator(`#day-${when}`).textContent();
  await page.locator(`#day-${sunday}`).waitFor();
  assert.match(await result(monday), /41/);
  assert.match(await result(sunday), /42/);
});

test("yesterday is asked about only while it is open", async () => {
  const yesterday = day(-1);
  const question = page.getByText("Bạn có tập buổi đó không?");
  const asked = async (session, recorded) => {
    await app.sql("delete from activities");
    await app.sql("delete from exercise_logs");
    await app.sql("delete from plan_days where day = $1", [yesterday]);
    await app.sql("insert into plan_days (day, session, football) values ($1, $2, $3)", [yesterday, session, session === "football"]);
    if (recorded) await app.sql("insert into activities (day, session, start_time, duration_minutes) values ($1, $2, '18:00', 40)", [yesterday, recorded]);
    await app.open(page, "/");
    await page.getByRole("link", { name: "Nhập tay trận, chạy" }).waitFor();
    return (await question.count()) > 0;
  };
  assert.equal(await asked("football", null), true);
  assert.equal(await asked("football", "match_sim"), false, "the run took the place of the match");
  assert.equal(await asked("strength_a", "match_sim"), true, "both fit in a day");
  assert.deepEqual(app.pageErrors, []);
});
