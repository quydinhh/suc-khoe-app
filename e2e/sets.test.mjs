// Logging a lift: nothing that was ticked off may get lost.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

let app, page, context, logger;

const saved = () =>
  app.sql("select s->>'kg', s->>'amount' from exercise_logs, jsonb_array_elements(sets) with ordinality as t(s, n) where exercise = 'back-squat' order by n");
const field = (set, name) => logger.getByRole("textbox", { name: `Hiệp ${set}, ${name}` });
const tick = (set) => logger.getByRole("button", { name: `Hiệp ${set} xong` });

async function openWorkout() {
  await app.open(page, `/workouts/strength_a?day=${day()}`);
  await logger.waitFor();
}

async function fillSet(set, kg, amount) {
  await field(set, "số kí").fill(kg);
  await field(set, "số lần").fill(amount);
}

before(async () => {
  app = await startApp();
  ({ page, context } = await app.newDevice());
  logger = page.locator('[data-logger="back-squat"]');
  await app.setUp(page);
});
after(() => app?.close());

test("a finished set is saved at once", async () => {
  await openWorkout();
  await fillSet(1, "60", "8");
  await tick(1).click();
  assert.equal(await eventually(saved, "60 8"), "60 8");
});

test("a set logged without a connection survives closing the app", async () => {
  await context.setOffline(true);
  await fillSet(2, "60", "7");
  await tick(2).click();
  await logger.getByText("Đã cất trong máy").waitFor();
  assert.equal(await saved(), "60 8");

  await page.goto("about:blank");
  await context.setOffline(false);
  await app.open(page, "/");
  assert.equal(await eventually(saved, "60 8\n60 7"), "60 8\n60 7");
});

test("a set whose weight was cleared is not sent, and what was saved stays", async () => {
  await openWorkout();
  await field(1, "số kí").fill("");
  await logger.getByRole("alert").filter({ hasText: "Chưa nhập số kí" }).waitFor();
  await page.waitForTimeout(1000); // longer than the pause before edits are sent
  assert.equal(await saved(), "60 8\n60 7");

  await field(1, "số kí").fill("62,5");
  assert.equal(await eventually(saved, "62.5 8\n60 7"), "62.5 8\n60 7");
});

test("a finished set takes two taps to delete", async () => {
  await openWorkout();
  while (!(await tick(2).evaluate((button) => button === [...button.closest("[data-logger]").querySelectorAll('[aria-label$=" xong"]')].at(-1)))) {
    await logger.getByRole("button", { name: "Bớt hiệp" }).click();
  }
  await logger.getByRole("button", { name: "Bớt hiệp" }).click();
  await page.waitForTimeout(1000);
  assert.equal(await saved(), "62.5 8\n60 7");

  await logger.getByRole("button", { name: "Xóa hiệp 2?" }).click();
  assert.equal(await eventually(saved, "62.5 8"), "62.5 8");
  assert.deepEqual(app.pageErrors, []);
});
