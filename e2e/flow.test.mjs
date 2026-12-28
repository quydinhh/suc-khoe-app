// A workout leads from set to set: what to do next is on the screen, under the thumb and clear of the rest timer.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

let app, page;

const WORKOUT = `/workouts/strength_a?day=${day()}`;
/** Longer than the time a second tap on the bar is dropped. */
const TAP_MS = 750;
const lift = () => page.locator("main:visible [data-logger]");
const title = () => lift().getByRole("heading", { level: 2 }).first();
const chips = () => lift().getByRole("list", { name: "Các hiệp" }).getByRole("button");
const strip = () => lift().getByRole("list", { name: "Các bài trong buổi" }).getByRole("button");
const bar = () => page.getByRole("region", { name: "Ghi hiệp" });
const finish = (set) => bar().getByRole("button", { name: `Xong hiệp ${set}`, exact: true });
const question = () => bar().getByRole("group", { name: "Hiệp cuối còn làm thêm được mấy lần nữa?" });
const answer = (value) => question().getByRole("button", { name: value, exact: true });
const timer = () => page.getByRole("region", { name: "Đếm giờ nghỉ" });
const current = (buttons) => buttons.evaluateAll((all) => all.findIndex((button) => button.getAttribute("aria-current") === "step"));
const scrolled = () => page.evaluate(() => Math.round(scrollY));

/** Whether all of it can be seen above the bar. */
async function isInView(target) {
  const box = await target.boundingBox();
  return box.y >= 0 && box.y + box.height <= (await bar().boundingBox()).y;
}
async function openWorkout() {
  await app.open(page, WORKOUT);
  await title().waitFor();
}
/** Gives the set a weight, since a new owner has no last one, and ticks it off. */
async function finishSet(set) {
  const kg = lift().getByRole("textbox", { name: /số kí/ });
  if ((await kg.count()) > 0) await kg.fill("20");
  await finish(set).click();
  await page.waitForTimeout(TAP_MS);
}
async function goTo(index) {
  await strip().nth(index).click();
  await page.waitForFunction((n) => [...document.querySelectorAll('main ol[aria-label="Các bài trong buổi"] button')].findIndex((button) => button.ariaCurrent === "step") === n, index);
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.sql("update plan_days set session = 'strength_a', manual = true, football = false where day = $1", [day()]);
});
after(() => app?.close());

test("a workout that has not begun opens at its first set", async () => {
  await openWorkout();
  assert.equal(await scrolled(), 0);
  assert.equal(await current(strip()), 0);
  assert.equal(await current(chips()), 0);
  await finish(1).waitFor();
});

test("after a set the next one is open and in view, and after the last one its question", async () => {
  const sets = await chips().count();
  const name = await title().innerText();
  for (let set = 1; set <= sets; set++) {
    await finishSet(set);
    if (set === sets) break;
    assert.equal(await current(chips()), set, `after set ${set}`);
    assert.ok(await isInView(lift().getByRole("button", { name: `Hiệp ${set + 1}, số lần, tăng` })), `numbers of set ${set + 1}`);
    await finish(set + 1).waitFor();
  }
  await question().waitFor();
  assert.equal(await title().innerText(), name);
});

test("the answer leads to the next lift, and correcting it later does not", async () => {
  await page.evaluate(() => scrollTo(0, 300));
  await answer("1").click();
  await page.waitForTimeout(TAP_MS);
  assert.equal(await current(strip()), 1);
  assert.equal(await scrolled(), 0);
  await finish(1).waitFor();

  await goTo(0);
  await lift().getByRole("group", { name: "Hiệp cuối còn làm thêm được" }).getByRole("button", { name: "2", exact: true }).click();
  assert.equal(await eventually(() => app.sql("select rir from exercise_logs"), "2"), "2");
  assert.equal(await current(strip()), 0);
  // The way on is still there.
  await bar().getByRole("button", { name: "Sang bài tiếp theo" }).click();
  await page.waitForTimeout(TAP_MS);
  assert.equal(await current(strip()), 1);
});

test("a workout left halfway opens at the set to go on with", async () => {
  await finishSet(1);
  await eventually(() => app.sql("select jsonb_array_length(sets) from exercise_logs where exercise <> 'back-squat'"), "1");
  await openWorkout();
  assert.equal(await current(strip()), 1);
  assert.equal(await current(chips()), 1);
  assert.ok(await isInView(lift().getByRole("button", { name: "Hiệp 2, số lần, tăng" })));
});

test("the rest timer leads back to the workout from another screen", async () => {
  await page.getByRole("link", { name: "Hôm nay" }).first().click();
  await page.getByRole("heading", { name: "Hôm nay", level: 1 }).waitFor();
  await timer().getByRole("link").click();
  await page.waitForURL(/workouts/);
  await finish(2).waitFor();
  assert.equal(await current(strip()), 1);
});

test("a double tap finishes one set, not two", async () => {
  await openWorkout();
  await lift().getByRole("textbox", { name: "Hiệp 2, số kí" }).fill("20");
  const { x, y, width, height } = await finish(2).boundingBox();
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.waitForTimeout(150);
  await finish(3).waitFor();
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.waitForTimeout(TAP_MS);
  assert.equal(await current(chips()), 2);
  assert.doesNotMatch(await chips().nth(2).getAttribute("aria-label"), /đã xong/);
  // It takes taps again after that.
  await finish(3).click();
  await page.waitForTimeout(TAP_MS);
  assert.match(await chips().nth(2).getAttribute("aria-label"), /đã xong/);
});

test("a finished set can be opened again and taken back", async () => {
  await chips().nth(0).click();
  await bar().getByRole("button", { name: "Bỏ dấu xong" }).click();
  await page.waitForTimeout(TAP_MS);
  assert.equal(await current(chips()), 0);
  await finish(1).click();
  await page.waitForTimeout(TAP_MS);
  await question().waitFor();
});

test("another exercise and an extra set are asked about the same way", async () => {
  await goTo(2);
  await lift().getByText("Đổi bài khác").click();
  const planned = await lift().getAttribute("data-logger");
  await lift().locator("details", { hasText: "Đổi bài khác" }).getByRole("button", { pressed: false }).first().click();
  const other = await lift().getAttribute("data-logger");
  assert.notEqual(other, planned);
  const sets = await chips().count();
  for (let set = 1; set <= sets; set++) await finishSet(set);
  await question().waitFor();

  await lift().getByText("Thêm, bớt hiệp").click();
  await lift().getByRole("button", { name: "Thêm hiệp" }).click();
  await question().waitFor({ state: "detached" });
  await finishSet(sets + 1);
  await answer("2").click();
  await page.waitForTimeout(TAP_MS);
  assert.equal(await current(strip()), 3);
  assert.equal(await eventually(() => app.sql("select jsonb_array_length(sets), rir from exercise_logs where exercise = $1", [other]), `${sets + 1} 2`), `${sets + 1} 2`);
  assert.deepEqual(app.pageErrors, []);
});
