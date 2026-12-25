// A workout leads from set to set: the next thing to tap is on the screen and clear of the rest timer.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

let app, page;

const WORKOUT = `/workouts/strength_a?day=${day()}`;
const lift = (index) => page.locator("main:visible li[id^=lift-] [data-logger]").nth(index);
const ticks = (index) => lift(index).getByRole("button", { name: / xong$/ });
const answer = (index, value) => lift(index).locator("fieldset").getByRole("button", { name: value, exact: true });
const timer = () => page.getByRole("region", { name: "Đếm giờ nghỉ" });
/** The page takes no taps for a moment while it moves by itself. */
const REST_MS = 800;
const scrolled = () => page.evaluate(() => Math.round(scrollY));

/** Waits until the page has come to rest. */
async function settle() {
  let from = -1;
  for (let to = await scrolled(); to !== from; to = await scrolled()) {
    from = to;
    await page.waitForTimeout(120);
  }
}
/** Whether all of it can be seen above the rest timer, or the tab bar without one. */
async function isInView(target) {
  await settle();
  const box = await target.boundingBox();
  const cover = (await timer().count()) > 0 ? timer() : page.getByRole("navigation").last();
  return box.y >= 0 && box.y + box.height <= (await cover.boundingBox()).y;
}
async function openWorkout() {
  await app.open(page, WORKOUT);
  await lift(0).waitFor();
  await settle();
}
/** Gives every open set a weight, since a new owner has no last one, and ticks it off. */
async function finishSet(index, set) {
  const kg = lift(index).getByRole("textbox", { name: /số kí/ }).nth(set);
  if ((await kg.count()) > 0) await kg.fill("20");
  await ticks(index).nth(set).click();
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.sql("update plan_days set session = 'strength_a', manual = true, football = false where day = $1", [day()]);
});
after(() => app?.close());

test("a workout that has not begun opens at its top", async () => {
  await openWorkout();
  assert.equal(await scrolled(), 0);
});

test("after a set the next one is in view, and after the last one its question", async () => {
  const sets = await ticks(0).count();
  for (let set = 0; set < sets; set++) {
    await finishSet(0, set);
    const next = set + 1 < sets ? ticks(0).nth(set + 1) : lift(0).locator("fieldset");
    assert.ok(await isInView(next), `after set ${set + 1}`);
  }
});

test("the answer leads to the next lift, and correcting it later does not", async () => {
  await answer(0, "1").click();
  await settle();
  const top = (await lift(1).locator("xpath=ancestor::li[1]").boundingBox()).y;
  assert.ok(top >= 0 && top < 80, `the next lift starts at ${top}`);

  await answer(0, "2").scrollIntoViewIfNeeded();
  await settle();
  const before = await scrolled();
  await answer(0, "2").click();
  await settle();
  assert.equal(await scrolled(), before);
  assert.equal(await eventually(() => app.sql("select rir from exercise_logs"), "2"), "2");
});

test("a workout left halfway opens at the set to go on with", async () => {
  await finishSet(1, 0);
  await eventually(() => app.sql("select jsonb_array_length(sets) from exercise_logs where exercise <> 'back-squat'"), "1");
  await openWorkout();
  assert.ok(await isInView(ticks(1).nth(1)));
});

test("the rest timer leads back to the workout from another screen", async () => {
  await page.getByRole("link", { name: "Hôm nay" }).last().click();
  await page.getByRole("heading", { name: "Hôm nay", level: 1 }).waitFor();
  await timer().getByRole("link").click();
  await page.waitForURL(/workouts/);
  await lift(0).waitFor();
  assert.ok(await isInView(ticks(1).nth(1)));
});

test("a double tap does not reach what the scroll brings under the finger", async () => {
  await openWorkout();
  const total = await ticks(1).count();
  const kg = lift(1).getByRole("textbox", { name: /số kí/ });
  for (let set = 1; set < total; set++) await kg.nth(set).fill("20");
  await settle();
  const { x, y, width, height } = await ticks(1).nth(1).boundingBox();
  const from = await scrolled();
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.waitForTimeout(150);
  await page.mouse.click(x + width / 2, y + height / 2);
  await settle();
  assert.notEqual(await scrolled(), from);
  assert.equal(await ticks(1).nth(2).getAttribute("aria-pressed"), "false");
  // It takes taps again once it rests.
  await page.waitForTimeout(REST_MS);
  await ticks(1).nth(1).click();
  assert.equal(await ticks(1).nth(1).getAttribute("aria-pressed"), "false");
});

test("another exercise and an extra set are asked about the same way", async () => {
  const [current, ...others] = await lift(2).locator("option").evaluateAll((options) => options.map(({ value }) => value));
  await lift(2).locator("select").selectOption(others[0]);
  assert.notEqual(await lift(2).getAttribute("data-logger"), current);
  const sets = await ticks(2).count();
  for (let set = 0; set < sets; set++) {
    await finishSet(2, set);
    await page.waitForTimeout(REST_MS);
  }
  assert.ok(await isInView(lift(2).locator("fieldset")));

  await lift(2).getByRole("button", { name: "Thêm hiệp" }).click();
  await lift(2).locator("fieldset").waitFor({ state: "detached" });
  await finishSet(2, sets);
  assert.ok(await isInView(lift(2).locator("fieldset")));
  await page.waitForTimeout(REST_MS);
  await answer(2, "2").click();
  await settle();
  const top = (await lift(3).locator("xpath=ancestor::li[1]").boundingBox()).y;
  assert.ok(top >= 0 && top < 80, `the next lift starts at ${top}`);
  assert.equal(await eventually(() => app.sql("select jsonb_array_length(sets), rir from exercise_logs where exercise = $1", [others[0]]), `${sets + 1} 2`), `${sets + 1} 2`);
  assert.deepEqual(app.pageErrors, []);
});
