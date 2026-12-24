// The week plan gives way when a day falls through.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

const TODAY = day();
let app, page;

const today = () => app.sql("select session, busy from plan_days where day = $1", [TODAY]);
/** How many days after today have the session that is due. */
const later = () => app.sql("select count(*) from plan_days where day > $1 and session = 'strength_a'", [TODAY]);

/** Opens the controls of today's card. The card of today starts unfolded. */
async function openControls() {
  await app.open(page, "/plan");
  const card = page.locator(`#day-${TODAY}`);
  await card.locator("summary", { hasText: "Đổi lịch" }).click();
  return card;
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  // A stored next week leaves room to move to, even on a Sunday.
  await app.open(page, `/plan?week=${day(7)}`);
  // Whatever weekday it is: nothing trained so far, and the first strength session is today.
  await app.sql("update plan_days set session = 'rest', football = false, manual = true where day < $1", [TODAY]);
  await app.sql("update plan_days set session = 'strength_a', football = false where day = $1", [TODAY]);
});
after(() => app?.close());

test("a day off moves its session to a later day", async () => {
  const card = await openControls();
  await card.getByRole("button", { name: "Hôm nay tôi nghỉ" }).click();
  await card.getByRole("button", { name: "Bỏ báo nghỉ" }).waitFor();
  assert.match(await today(), /true$/);
  assert.notEqual(await later(), "0");
});

test("taking the day off back offers training again", async () => {
  const card = await openControls();
  await card.getByRole("button", { name: "Bỏ báo nghỉ" }).click();
  await card.getByRole("button", { name: "Hôm nay tôi nghỉ" }).waitFor();
  assert.match(await today(), /false$/);
});

test("a session picked by hand stays where it is", async () => {
  const card = await openControls();
  await card.getByRole("button", { name: "Strength B" }).click();
  await page.getByRole("status").first().waitFor();
  assert.equal(await today(), "strength_b false");
  assert.deepEqual(app.pageErrors, []);
});
