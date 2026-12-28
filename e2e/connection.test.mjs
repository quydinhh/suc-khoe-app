// On the way back a server's answer can get lost, although the server did save. That must not look like a failed save.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

const PROBLEM = "Chưa mở được trang này";
let app, page;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
beforeEach(async () => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await app.sql("delete from daily_checkins");
  await app.open(page, "/checkin");
  await page.fill('input[name="restingHr"]', "58");
});
after(() => app?.close());

const isSave = (request) => request.method() === "POST" && "next-action" in request.headers();
const save = () => page.getByRole("button", { name: "Lưu", exact: true }).click();
const saved = () => app.sql("select day::text, resting_hr from daily_checkins");

/** Handles the next `times` saves with `answer`, and leaves everything else alone. */
async function onSave(times, answer) {
  let count = 0;
  await page.route("**/checkin", async (route) => {
    if (!isSave(route.request())) return route.continue();
    count += 1;
    return count <= times ? answer(route) : route.continue();
  });
  return () => count;
}

test("a save whose answer gets lost still ends on Today", async () => {
  const saves = await onSave(1, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await save();
  await page.waitForURL(`${app.base}/`);
  await page.getByRole("link", { name: /Tim nghỉ\s*58/ }).waitFor();
  assert.equal(saves(), 2);
  assert.equal(await saved(), `${day()} 58`);
  assert.equal(await page.getByText(PROBLEM).count(), 0);
});

test("a save whose answer is cut off still ends on Today", async () => {
  await onSave(1, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.body()).subarray(0, 40) });
  });
  await save();
  await page.waitForURL(`${app.base}/`);
  await page.getByRole("link", { name: /Tim nghỉ\s*58/ }).waitFor();
  assert.equal(await page.getByText(PROBLEM).count(), 0);
});

test("without a connection the numbers stay in the form", async () => {
  await onSave(2, (route) => route.abort("internetdisconnected"));
  await save();
  await page.getByRole("alert").filter({ hasText: "Chưa lưu được" }).waitFor();
  assert.equal(await page.locator('input[name="restingHr"]').inputValue(), "58");
  assert.equal(await saved(), "");

  await save();
  await page.waitForURL(`${app.base}/`);
  assert.equal(await saved(), `${day()} 58`);
});

test("a screen that arrives cut off opens again by itself", async () => {
  let cut = 0;
  await page.route(/\/progress\?_rsc=/, async (route) => {
    const response = await route.fetch();
    const body = await response.body();
    if (cut > 0 || "next-router-prefetch" in route.request().headers()) return route.fulfill({ response, body });
    cut += 1;
    return route.fulfill({ response, body: body.subarray(0, Math.floor(body.length * 0.6)) });
  });
  await app.open(page, "/");
  await page.getByRole("link", { name: "Tiến bộ" }).click();
  await page.waitForURL(`${app.base}/progress`);
  assert.equal(await eventually(() => cut, 1), 1);
  await page.getByText("Thường lệch").or(page.getByText("sáng có số")).first().waitFor();
  assert.equal(await page.getByText(PROBLEM).count(), 0);
});
