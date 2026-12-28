// Coming back to an app that stayed open: new numbers appear, typed ones stay, and nothing is claimed to be kept that is not.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, openSheet, startApp } from "./app.mjs";

const TODAY = day();
let app, page, other;

/** Leaves the app and comes back after `ms`, by moving the browser's clock. */
async function away(ms) {
  const look = (state) =>
    other.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", { value: visibility, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await look("hidden");
  await other.evaluate((passed) => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + passed;
  }, ms);
  await look("visible");
  await other.waitForLoadState("networkidle");
}

/** Saved on the first device while the other one is open. */
async function saveRestingHr(value) {
  await app.open(page, `/checkin?day=${TODAY}`);
  await page.fill('input[name="restingHr"]', value);
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
}

async function tickSet(target, exercise, kg) {
  const logger = target.locator(`[data-logger="${exercise}"]`);
  await logger.getByRole("textbox", { name: "Hiệp 1, số kí" }).fill(kg);
  await logger.getByRole("textbox", { name: "Hiệp 1, số lần" }).fill("8");
  await logger.getByRole("button", { name: "Xong hiệp 1" }).click();
  return logger;
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  ({ page: other } = await app.newDevice());
  await app.signIn(other);
  await other.waitForURL(`${app.base}/`);
});
after(() => app?.close());

test("numbers saved elsewhere appear after a minute away", async () => {
  await app.open(other, "/");
  await saveRestingHr("52");
  await away(61_000);
  await other.getByRole("link", { name: /Tim nghỉ\s*52/ }).waitFor();
});

test("a form that is being filled in keeps what was typed", async () => {
  await app.open(other, `/checkin?day=${TODAY}`);
  await other.fill('input[name="readiness"]', "80");
  await saveRestingHr("53");
  await away(61_000);
  await other.waitForTimeout(1000);
  assert.equal(await other.inputValue('input[name="readiness"]'), "80");

  for (const [path, title, field, value] of [
    ["/progress", "Cân nặng", "kg", "80,4"],
    ["/settings", "Hồ sơ", "heightCm", "171"],
  ]) {
    await app.open(other, path);
    await openSheet(other, title);
    const input = other.locator(`main:visible input[name="${field}"]`);
    await input.fill(value);
    await away(61_000);
    await other.waitForTimeout(1000);
    assert.equal(await input.inputValue(), value);
  }
});

test("a form nobody touched shows the new number", async () => {
  await app.open(other, `/checkin?day=${TODAY}`);
  await saveRestingHr("54");
  await away(61_000);
  assert.equal(await eventually(() => other.inputValue('input[name="restingHr"]'), "54"), "54");
});

test("two tabs without a connection keep each other's sets", async () => {
  const { page: first, context } = await app.newDevice();
  await app.signIn(first);
  await first.waitForURL(`${app.base}/`);
  const second = await context.newPage();
  const url = `/workouts/strength_a?day=${TODAY}`;
  await app.open(first, url);
  await app.open(second, url);
  await second.getByRole("list", { name: "Các bài trong buổi" }).getByRole("button").nth(1).click();
  const exercises = await Promise.all([first, second].map((tab) => tab.locator("[data-logger]").getAttribute("data-logger")));
  assert.notEqual(exercises[0], exercises[1]);
  await context.setOffline(true);
  await (await tickSet(first, exercises[0], "60")).getByText("Đã cất trong máy").waitFor();
  await (await tickSet(second, exercises[1], "50")).getByText("Đã cất trong máy").waitFor();
  const waiting = await second.evaluate(() => localStorage.getItem("unsent-sets"));
  assert.ok(waiting.includes(exercises[0]) && waiting.includes(exercises[1]));
  await context.close();
});

test("a phone without room says so instead of claiming the set is kept", async () => {
  await app.open(other, `/workouts/strength_a?day=${TODAY}`);
  // A lift the test above leaves alone: its tabs may still send their sets while they close.
  await other.getByRole("list", { name: "Các bài trong buổi" }).getByRole("button").nth(2).click();
  const exercise = await other.locator("[data-logger]").getAttribute("data-logger");
  await other.context().setOffline(true);
  await other.evaluate(() => {
    for (let size = 1 << 20, n = 0; size >= 1; ) {
      try {
        localStorage.setItem(`filler-${n++}`, "x".repeat(size));
      } catch {
        size >>= 1;
      }
    }
  });
  const logger = await tickSet(other, exercise, "60");
  await logger.getByText("Máy hết chỗ lưu. Đừng đóng app cho tới khi có mạng.").waitFor();
  await other.context().setOffline(false);
  await other.evaluate(() => window.dispatchEvent(new Event("online")));
  assert.equal(await eventually(() => app.sql("select count(*) from exercise_logs where exercise = $1", [exercise]), "1"), "1");
  assert.deepEqual(app.pageErrors, []);
});
