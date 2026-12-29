// The week plan gives way when a day falls through.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, openDay, openSheet, startApp } from "./app.mjs";

const TODAY = day();
let app, page;

const today = () => app.sql("select session, busy from plan_days where day = $1", [TODAY]);
/** How many days after today have the session that is due. */
const later = () => app.sql("select count(*) from plan_days where day > $1 and session = 'strength_a'", [TODAY]);

async function openControls() {
  await app.open(page, "/plan");
  return openDay(page, TODAY);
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

test("a new plan has no match until the owner picks a day", async () => {
  const booked = () => app.sql("select string_agg(day::text, ',') from plan_days where football or session = 'football'");
  assert.equal(await booked(), "");
  const chosen = day(8);
  await app.open(page, `/plan?week=${chosen}`);
  const card = await openDay(page, chosen);
  await card.getByRole("button", { name: "Có trận đá banh" }).click();
  assert.equal(await eventually(booked, chosen), chosen);
  await card.getByRole("button", { name: "Có trận đá banh" }).click();
  assert.equal(await eventually(booked, ""), "");
});

test("a day spent coaching has no training of its own", async () => {
  await app.sql("update plan_days set session = 'strength_a', manual = false, football = false where day = $1", [TODAY]);
  const card = await openControls();
  await card.getByRole("button", { name: "Làm coach" }).click();
  assert.equal(await eventually(today, "rest false"), "rest false");
  assert.notEqual(await later(), "0", "the session moves to a later day");
  await card.getByRole("button", { name: "Làm coach" }).click();
  await eventually(() => app.sql("select coach from plan_days where day = $1", [TODAY]), "false");
});

test("a session picked by hand stays where it is", async () => {
  const card = await openControls();
  await card.getByRole("button", { name: "Đổi buổi tập" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Strength B" }).click();
  await page.getByRole("status").first().waitFor();
  assert.equal(await today(), "strength_b false");
});

/** Picks the usual match days, 0 for Monday, and saves. */
async function saveUsualDays(weekdays) {
  await app.open(page, "/settings");
  await openSheet(page, "Lịch tuần mặc định");
  for (let index = 0; index < 7; index += 1) {
    const box = page.locator(`input[name="football"][value="${index}"]`);
    if ((await box.isChecked()) !== weekdays.includes(index)) await page.locator(`label:has(input[name="football"][value="${index}"])`).click();
  }
  await page.getByRole("button", { name: "Lưu lịch mặc định" }).click();
  await page.getByRole("status").filter({ hasText: "Đã lưu." }).waitFor();
}
/** The weekdays with a match in the week that starts `offset` days after this Monday. */
const matches = (offset) =>
  app.sql(
    "select string_agg((extract(isodow from day) - 1)::text, ',' order by day) from plan_days where football and day between date_trunc('week', $1::date)::date + $2::int and date_trunc('week', $1::date)::date + $2::int + 6",
    [TODAY, offset],
  );

test("a new usual week also moves the weeks that are laid out already", async () => {
  await saveUsualDays([1, 3]);
  await app.open(page, `/plan?week=${day(14)}`);
  assert.equal(await matches(7), "1,3");
  assert.equal(await matches(14), "1,3");
  // The match of next Tuesday is called off by hand.
  const tuesday = await app.sql("select (date_trunc('week', $1::date)::date + 8)::text", [TODAY]);
  await app.open(page, `/plan?week=${tuesday}`);
  const card = await openDay(page, tuesday);
  await card.getByRole("button", { name: "Có trận đá banh" }).click();
  assert.equal(await eventually(() => matches(7), "3"), "3");

  await saveUsualDays([1, 4]);
  assert.equal(await matches(7), "4", "the day changed by hand stays without a match");
  assert.equal(await matches(14), "1,4");
  const sessions = await app.sql("select count(*) from plan_days where day > $1 and football <> (session = 'football')", [TODAY]);
  assert.equal(sessions, "0", "every match day has its match and no other day has one");
  assert.deepEqual(app.pageErrors, []);
});
