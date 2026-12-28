// A swipe from the left edge of the iPhone is the browser's "back". It has to go one step back, wherever the owner is.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, openSheet, startApp } from "./app.mjs";

let app, page;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

const main = () => page.locator("main:visible").first();
const swipe = () => page.evaluate(() => window.history.back());
const path = () => page.evaluate(() => window.location.pathname);
/** Long enough for a step too many to show. */
const settle = () => page.waitForTimeout(500);

async function isAt(expected) {
  assert.equal(await eventually(path, expected), expected);
  await settle();
  assert.equal(await path(), expected);
}

/** From the week to an exercise, three screens deep. */
async function toExercise() {
  await page.locator("nav").getByRole("link", { name: "Lịch tuần" }).click();
  await isAt("/plan");
  await main().getByRole("link", { name: /^Giáo án và bài tập/ }).click();
  await isAt("/exercises");
  await main().locator('a[href^="/exercises/"]').first().click();
  await page.waitForURL(/\/exercises\/.+/);
  await settle();
}

test("each swipe goes one screen back", async () => {
  await app.open(page, "/");
  await toExercise();
  await swipe();
  await isAt("/exercises");
  await swipe();
  await isAt("/plan");
  await swipe();
  await isAt("/");
});

test("after the back link, a swipe does not open the screen that was just left", async () => {
  await app.open(page, "/");
  await toExercise();
  await main().getByRole("link", { name: "Giáo án" }).first().click();
  await isAt("/exercises");
  await main().getByRole("link", { name: "Lịch tuần" }).click();
  await isAt("/plan");
  await swipe();
  await isAt("/");
});

test("jumps within a screen are not steps", async () => {
  await app.open(page, "/");
  await page.locator("nav").getByRole("link", { name: "Lịch tuần" }).click();
  await isAt("/plan");
  for (const link of await main().getByRole("list", { name: "Tổng quan tuần" }).getByRole("link").all()) await link.click();
  await swipe();
  await isAt("/");
});

test("a swipe closes what is open over the screen, and only that", async () => {
  await app.open(page, "/");
  await page.locator("nav").getByRole("link", { name: "Cài đặt" }).click();
  await isAt("/settings");
  for (let round = 0; round < 2; round += 1) {
    const sheet = await openSheet(page, /^Hồ sơ/);
    await sheet.waitFor();
    await swipe();
    await sheet.waitFor({ state: "hidden" });
    await isAt("/settings");
  }
  // Closed by hand, it is no step any more.
  for (const name of [/^Hồ sơ/, /^Tài khoản/]) {
    const sheet = await openSheet(page, name);
    await sheet.getByRole("button", { name: "Đóng" }).click();
    await sheet.waitFor({ state: "hidden" });
  }
  await swipe();
  await isAt("/");
});

test("a saved form is not opened again", async () => {
  await app.open(page, "/plan");
  await page.locator("nav").getByRole("link", { name: "Hôm nay" }).click();
  await isAt("/");
  await main().getByRole("link", { name: /^Nhập tay giấc ngủ/ }).click();
  await isAt("/checkin");
  await main().locator('input[name="readiness"]').fill("80");
  await main().getByRole("button", { name: /^Lưu/ }).click();
  await isAt("/");
  await main().getByText("80", { exact: true }).first().waitFor();
  await swipe();
  await isAt("/plan");
});

test("a set that was just done shows on the way back", async () => {
  await app.sql("update plan_days set session = 'strength_a', manual = true, football = false where day = $1", [day()]);
  const openWorkout = async () => {
    await main().locator('a[href*="/workouts/strength_a"]').first().click();
    await isAt("/workouts/strength_a");
  };
  const doSet = async (set) => {
    const kg = main().getByRole("textbox", { name: /số kí/ });
    if ((await kg.count()) > 0) await kg.fill("20");
    await page.getByRole("button", { name: `Xong hiệp ${set}`, exact: true }).click();
    await eventually(() => app.sql("select jsonb_array_length(sets) from exercise_logs where day = $1", [day()]), String(set));
    await settle();
  };
  await app.open(page, "/plan");
  await page.locator("nav").getByRole("link", { name: "Hôm nay" }).click();
  await isAt("/");
  await openWorkout();
  await doSet(1);
  await swipe();
  await isAt("/");
  await main().getByText("Đang tập · 1/").waitFor();
  const one = await main().locator("details", { hasText: "Đang tập ·" }).textContent();

  await openWorkout();
  await doSet(2);
  await main().getByRole("link", { name: "Hôm nay" }).click();
  await isAt("/");
  const two = await main().locator("details", { hasText: "Đang tập ·" }).textContent();
  assert.ok(two.length > one.length, `${one} → ${two}`);
  await swipe();
  await isAt("/plan");
});

test("a swipe leaves a run that is going on alone", async () => {
  await app.open(page, "/plan");
  await main().getByRole("link", { name: /^Giáo án và bài tập/ }).click();
  await isAt("/exercises");
  await page.evaluate((href) => window.location.assign(href), `/workouts/match_sim?day=${day()}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Bắt đầu chạy" }).click();
  const run = page.getByRole("dialog", { name: "Đang chạy" });
  await run.waitFor();
  for (let round = 0; round < 3; round += 1) {
    await swipe();
    await settle();
    assert.equal(await path(), "/workouts/match_sim");
    assert.ok(await run.isVisible());
  }
  await run.getByRole("button", { name: "Tạm dừng" }).click();
  await run.getByRole("button", { name: "Kết thúc buổi chạy" }).click();
  await run.waitFor({ state: "hidden" });
  await swipe();
  await isAt("/exercises");
  assert.deepEqual(app.pageErrors, []);
});
