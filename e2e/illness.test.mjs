// Being ill, being well again, and being away for several days.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

const TODAY = day();
let app, page;

const plan = () => app.sql("select day, session, football, coach, busy, manual, done from plan_days order by day");
const daysOff = () => app.sql("select string_agg(day::text, ' ' order by day) from plan_days where busy and day >= $1", [TODAY]);
const main = () => page.locator("main:visible");
const button = (name) => main().getByRole("button", { name, exact: true });
const label = (of) => `${["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(of).getUTCDay()]} ${of.slice(8)}/${of.slice(5, 7)}`;
/** Moves everything said about feeling ill to earlier, as if days had passed without opening the app. */
const daysLater = async (days) => {
  await app.sql("update daily_checkins set day = day - $1::int where feeling is not null", [days]);
  await app.sql("update plan_days set busy = false, session = 'strength_a', manual = true where day = $1", [TODAY]);
  await app.sql("delete from app_state where key like 'plan_%'");
};

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, `/plan?week=${day(14)}`);
});
after(() => app?.close());

beforeEach(async () => {
  await app.sql("delete from daily_checkins");
  await app.sql("update plan_days set busy = false, football = false, done = false, session = 'zone2', manual = true where day >= $1", [TODAY]);
  await app.sql("update plan_days set session = 'strength_a' where day = $1", [TODAY]);
  await app.open(page, "/");
});

test("an illness calls training off until the owner is well, then starts lightly", async () => {
  await button("Tôi bị ốm").click();
  await main().getByText("Nghỉ vì ốm").waitFor();
  await main().getByText("Nghỉ hẳn khi đang ốm").waitFor();
  assert.equal(await main().getByText("Ngày mai").count(), 0);
  assert.equal(await daysOff(), TODAY);

  await daysLater(3);
  await app.open(page, "/");
  await main().getByText("Nghỉ vì ốm").waitFor();
  await main().getByText("Ngày ốm thứ 4").waitFor();
  assert.equal(await daysOff(), TODAY);

  await button("Tôi khỏe rồi").click();
  await main().getByText("Tập nhẹ 3 ngày rồi trở lại bình thường.").waitFor();
  assert.equal(await daysOff(), "");
  assert.equal(await app.sql("select feeling from daily_checkins where day = $1", [TODAY]), "well");
  await app.sql("update plan_days set session = 'strength_a', football = false, manual = true where day = $1", [TODAY]);
  await app.open(page, "/");
  await main().getByText("Tập nhẹ sau ốm, ngày 1/3").waitFor();
  await button("Đổi hôm nay sang Zone 2").waitFor();
});

test("a mistaken report leaves the plan as it was", async () => {
  const before = await plan();
  await button("Tôi bị ốm").click();
  await button("Tôi không ốm").click();
  await main().getByText("Đã bỏ báo ốm.").waitFor();
  assert.equal(await plan(), before);
  assert.equal(await app.sql("select count(*) from daily_checkins where feeling is not null"), "0");
});

test("an illness can begin on a rest day as well", async () => {
  await app.sql("update plan_days set session = 'rest', manual = true where day = $1", [TODAY]);
  await app.open(page, "/");
  await button("Tôi bị ốm").click();
  await main().getByText("Nghỉ vì ốm").waitFor();
  assert.equal(await app.sql("select feeling from daily_checkins where day = $1", [TODAY]), "sick");
});

test("several days off take two taps, and one to take them back", async () => {
  const until = day(4);
  await button("Hôm nay tôi nghỉ").click();
  await button(label(until)).click();
  await main().getByText("Đã báo nghỉ từ").waitFor();
  assert.equal(await daysOff(), [0, 1, 2, 3, 4].map(day).join(" "));
  await button(`Bỏ hết tới ${label(until)}`).click();
  assert.equal(await eventually(daysOff, ""), "");
});

test("a trip can be called off ahead in the week screen, and undone", async () => {
  const from = day(7);
  await app.open(page, `/plan?week=${from}`);
  const card = page.locator(`#day-${from}`);
  const controls = card.locator("summary", { hasText: "Đổi lịch" });
  if (!(await controls.isVisible())) await card.locator("summary").first().click();
  await controls.click();
  await card.getByRole("button", { name: "Báo nghỉ ngày này" }).click();
  const chip = card.getByRole("button", { name: label(day(11)), exact: true });
  await chip.waitFor();
  const before = await plan();
  await chip.click();
  assert.equal(await eventually(daysOff, [7, 8, 9, 10, 11].map(day).join(" ")), [7, 8, 9, 10, 11].map(day).join(" "));
  await button("Hoàn tác").click();
  await page.getByText("Đã hoàn tác.").waitFor();
  assert.equal(await plan(), before);
});

test("nothing went wrong inside the pages", () => assert.deepEqual(app.pageErrors, []));
