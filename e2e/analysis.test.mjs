// Claude reads the numbers again only on days when more of them came in after the first reading.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, openSheet, startApp } from "./app.mjs";

let app, page, key;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, "/settings");
  await (await openSheet(page, "Claude phân tích")).getByRole("button", { name: "Tạo mã kết nối" }).click();
  key = await page.getByLabel("Mã kết nối", { exact: true }).inputValue();
});
after(() => app?.close());

const call = (init) => fetch(`${app.base}/api/coach`, { ...init, headers: { authorization: `Bearer ${key}` } });
const read = async () => (await (await call()).json()).todayAnalysis;
const write = async (headline) => {
  const response = await call({ method: "PUT", body: JSON.stringify({ headline, points: [{ tone: "good", text: "Số bịa để thử." }] }) });
  assert.equal(response.status, 200);
};
/** Saved a while ago, as numbers usually are when Claude reads them. */
const letTimePass = () => app.sql("update daily_checkins set updated_at = updated_at - interval '1 minute'");
async function saveCheckin(field, value, date = day()) {
  await app.open(page, `/checkin?day=${date}`);
  await page.fill(`input[name="${field}"]`, value);
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  await page.waitForLoadState("networkidle");
}

test("nothing has been said before the first reading", async () => {
  await saveCheckin("restingHr", "58");
  await letTimePass();
  assert.equal(await read(), null);
});

test("a day without more numbers is read once", async () => {
  await write("Bản buổi sáng");
  const analysis = await read();
  assert.equal(analysis.day, day());
  assert.equal(analysis.headline, "Bản buổi sáng");
  assert.equal(analysis.newNumbers, false);
});

test("how the owner feels is not a new number", async () => {
  // The buttons only show on a day with training.
  await app.sql("update plan_days set session = 'strength_a', manual = true where day = $1", [day()]);
  await app.open(page, "/");
  await page.getByRole("button", { name: "Tôi thấy mệt" }).click();
  assert.equal(await eventually(() => app.sql("select feeling from daily_checkins"), "tired"), "tired");
  assert.equal((await read()).newNumbers, false);
});

test("numbers sent later in the day ask for a second reading", async () => {
  await saveCheckin("restingHr", "57");
  assert.equal((await read()).newNumbers, true);

  await letTimePass();
  await read();
  await write("Bản buổi chiều");
  assert.equal((await read()).newNumbers, false);
  await app.open(page, "/");
  const card = page.locator("summary", { hasText: /Bản buổi chiềuClaude nhận xét lúc \d\d:\d\d/ });
  await card.waitFor();
  assert.equal(await page.getByText("Bản buổi sáng").count(), 0);
});

test("saving the same numbers again is nothing new", async () => {
  await letTimePass();
  await read();
  await write("Lần ba");
  await app.open(page, `/checkin?day=${day()}`);
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  assert.equal((await read()).newNumbers, false);
});

test("minutes per heart rate zone go out under the watch's names", async () => {
  await app.sql("insert into activities (day, session, duration_minutes, zone1_minutes, zone2_minutes) values ($1, 'zone2', 60, 47, 9)", [day(-7)]);
  const { activities } = await (await call()).json();
  assert.deepEqual(activities[0].heartZoneMinutes, { "Ưa khí cơ bản": 47, "Ưa khí nâng cao": 9 });
  assert.equal("zone2Minutes" in activities[0], false);
  await app.sql("delete from activities");
});

test("numbers sent while Claude is writing are not taken as read", async () => {
  await read();
  await saveCheckin("restingHr", "56");
  await write("Bản viết từ số cũ");
  assert.equal((await read()).newNumbers, true);

  await letTimePass();
  await read();
  await write("Bản viết từ số mới");
  assert.equal((await read()).newNumbers, false);
});

test("correcting an old day changes nothing for today, deleting today's numbers does", async () => {
  await saveCheckin("restingHr", "60", day(-20));
  assert.equal((await read()).newNumbers, false);

  await app.open(page, `/checkin?day=${day()}`);
  await page.getByRole("button", { name: "Xóa số liệu ngày này" }).click();
  await page.getByRole("button", { name: "Chạm lần nữa để xóa" }).click();
  await page.waitForURL(`${app.base}/`);
  assert.equal((await read()).newNumbers, true);
});
