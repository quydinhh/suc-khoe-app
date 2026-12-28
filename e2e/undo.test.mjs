// A change of the plan says what moved where it can be seen, and can be taken back exactly.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { day, eventually, openDay, startApp } from "./app.mjs";

const TODAY = day();
const TAB_BAR = 57;
let app, page;

const plan = () => app.sql("select day, session, football, coach, busy, manual, done from plan_days order by day");
const undo = () => page.locator("main:visible").getByRole("button", { name: "Hoàn tác" });
const button = (name) => page.locator("main:visible").getByRole("button", { name, exact: true });

/** Opens the controls of one day in its week. */
async function openControls(of) {
  await app.open(page, `/plan?week=${of}`);
  return openDay(page, of);
}
/** Makes a change, takes it back, and expects the same plan as before. */
async function takeBack(change) {
  const before = await plan();
  await change();
  await undo().waitFor();
  assert.notEqual(await plan(), before);
  await undo().click();
  await page.getByText("Đã hoàn tác.").waitFor();
  assert.equal(await plan(), before);
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, `/plan?week=${day(7)}`);
});
after(() => app?.close());

beforeEach(async () => {
  await app.sql("update plan_days set session = 'strength_a', manual = true, football = false, busy = false, done = false where day = $1", [TODAY]);
});

test("what a change moved is on the screen, wherever the day is", async () => {
  const card = await openControls(day(1));
  await card.getByRole("button", { name: "Báo nghỉ ngày này" }).click();
  await undo().waitFor();
  const box = await page.locator("main:visible").getByRole("status").filter({ hasText: "Đã báo nghỉ" }).boundingBox();
  assert.ok(box.y > 0 && box.y + box.height <= page.viewportSize().height - TAB_BAR, `it is at ${box.y}`);
  await undo().click();
  await page.getByText("Đã hoàn tác.").waitFor();
});

test("a match, a day off, another session and coaching days can be taken back", async () => {
  await takeBack(async () => (await openControls(day(1))).getByRole("button", { name: "Có trận đá banh" }).click());
  await takeBack(async () => {
    await (await openControls(TODAY)).getByRole("button", { name: "Đổi buổi tập" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Zone 2 + giãn cơ" }).click();
  });
  await takeBack(async () => {
    await app.open(page, "/");
    await button("Hôm nay tôi nghỉ").click();
  });
  await takeBack(async () => {
    await app.open(page, `/plan?week=${day(7)}`);
    await button(/^Ngày làm coach tuần này/).click();
    await page.getByRole("dialog").getByRole("button", { name: "T2 · T4 · T6" }).click();
  });
});

test("the answer is gone after leaving the screen", async () => {
  await (await openControls(day(1))).getByRole("button", { name: "Có trận đá banh" }).click();
  await undo().waitFor();
  const open = async (tab) => {
    await page.getByRole("navigation").last().getByRole("link", { name: tab }).click();
    await page.locator("main:visible").getByRole("heading", { name: tab, level: 1 }).waitFor();
  };
  await open("Hôm nay");
  await open("Lịch tuần");
  assert.equal(await undo().count(), 0);
});

test("a day off on a match day gives the match back", async () => {
  await (await openControls(TODAY)).getByRole("button", { name: "Có trận đá banh" }).click();
  await undo().waitFor();
  await takeBack(async () => {
    await app.open(page, "/");
    await button("Hôm nay tôi nghỉ").click();
  });
  assert.equal(await app.sql("select football from plan_days where day = $1", [TODAY]), "true");
});

test("training recorded after the change is not taken back with it", async () => {
  // Both on the same day: tomorrow is in another week on Sundays, and today's training has no part in a change there.
  await (await openControls(TODAY)).getByRole("button", { name: "Có trận đá banh" }).click();
  await undo().waitFor();
  await app.sql("update plan_days set done = true where day = $1", [TODAY]);
  const before = await plan();
  await undo().click();
  await page.getByText("Lịch đã đổi thêm sau đó nên không hoàn tác được.").waitFor();
  assert.equal(await plan(), before);
});

test("a change that arrives twice offers nothing to take back", async () => {
  const card = await openControls(day(1));
  let sent = 0;
  await page.route("**/plan*", async (route) => {
    if (route.request().method() !== "POST" || sent++ > 0) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await card.getByRole("button", { name: "Làm coach" }).click();
  await page.locator("main:visible").getByRole("status").filter({ hasText: "ngày làm coach" }).waitFor();
  await page.unroute("**/plan*");
  assert.equal(sent, 2);
  assert.equal(await undo().count(), 0);
  assert.equal(await eventually(() => app.sql("select coach from plan_days where day = $1", [day(1)]), "true"), "true");
  assert.deepEqual(app.pageErrors, []);
});
