// Claude reads the numbers again only on days when more of them came in after the first reading.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

let app, page, key;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, "/settings");
  await page.getByRole("button", { name: "Tạo mã kết nối" }).click();
  key = await page.getByLabel("Mã kết nối", { exact: true }).inputValue();
});
after(() => app?.close());

const call = (init) => fetch(`${app.base}/api/coach`, { ...init, headers: { authorization: `Bearer ${key}` } });
const read = async () => (await (await call()).json()).todayAnalysis;
const write = async (headline) => {
  const response = await call({ method: "PUT", body: JSON.stringify({ headline, points: [{ tone: "good", text: "Số bịa để thử." }] }) });
  assert.equal(response.status, 200);
};
async function saveCheckin(field, value) {
  await app.open(page, "/checkin");
  await page.fill(`input[name="${field}"]`, value);
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  await page.waitForLoadState("networkidle");
}

test("nothing has been said before the first reading", async () => {
  await saveCheckin("restingHr", "58");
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

  await write("Bản buổi chiều");
  assert.equal((await read()).newNumbers, false);
  await app.open(page, "/");
  const card = page.locator("div", { hasText: /^Claude nhận xét lúc \d\d:\d\dBản buổi chiều$/ }).first();
  await card.waitFor();
  assert.equal(await page.getByText("Bản buổi sáng").count(), 0);
});
