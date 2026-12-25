// Today gives one advice: what Claude wrote for another state of the owner makes way for what the app says now.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { day, eventually, startApp } from "./app.mjs";

const HEADLINE = "Hồi tốt, tập đủ buổi tạ";
const FIELDS = ["readiness", "sleep_minutes", "hrv_ms", "resting_hr", "feeling"];
let app, page, key;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, "/settings");
  await page.getByRole("button", { name: "Tạo mã kết nối" }).click();
  key = await page.getByLabel("Mã kết nối", { exact: true }).inputValue();
  // Nothing hard on the days before, or that alone would hold the weights.
  await app.sql("update plan_days set session = 'rest', manual = true, football = false where day in ($1, $2)", [day(-1), day(-2)]);
});
after(() => app?.close());

beforeEach(() => app.sql("update plan_days set session = 'strength_a', manual = true, football = false, done = false where day = $1", [day()]));

const call = (init) => fetch(`${app.base}/api/coach`, { ...init, headers: { authorization: `Bearer ${key}` } });
/** Claude reads the numbers and leaves its analysis. Returns what it read. */
async function analyse() {
  const read = await (await call()).json();
  const { status } = await call({ method: "PUT", body: JSON.stringify({ headline: HEADLINE, points: [{ tone: "act", text: "Squat tăng lên 85 kg." }] }) });
  assert.equal(status, 200);
  return read;
}
/** All that is known of one morning; what is left out is unknown. */
const morning = (ago, values) =>
  app.sql(
    `insert into daily_checkins (day, ${FIELDS.join(", ")}) values ($1, $2, $3, $4, $5, $6) on conflict (day) do update set ${FIELDS.map((field) => `${field} = excluded.${field}`).join(", ")}`,
    [day(-ago), ...FIELDS.map((field) => values[field] ?? null)],
  );
const text = async () => (await page.locator("main:visible").first().innerText()).replace(/\s+/g, " ");
const isShown = async () => (await text()).includes(HEADLINE);
async function today() {
  await app.open(page, "/");
  return text();
}

test("an analysis from before levels were kept is shown", async () => {
  await morning(0, { readiness: 62 });
  await app.sql("insert into analyses (day, session, headline, points) values ($1, 'strength_a', $2, '[]')", [day(), HEADLINE]);
  assert.match(await today(), new RegExp(HEADLINE));
});

test("saying one is tired takes the analysis away, taking that back brings it again", async () => {
  await morning(0, { readiness: 85, sleep_minutes: 450 });
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
  const tired = page.getByRole("button", { name: "Tôi thấy mệt" });
  await tired.click();
  await page.getByText("Tập nhẹ hơn lịch").waitFor();
  assert.equal(await eventually(isShown, false), false);
  await tired.click();
  await page.getByText("Tập đủ như lịch").waitFor();
  assert.equal(await eventually(isShown, true), true);
});

test("numbers that come in later only matter when they change the advice", async () => {
  await morning(0, {});
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
  await morning(0, { readiness: 92 });
  assert.match(await today(), new RegExp(HEADLINE));
  await morning(0, { readiness: 62 });
  assert.doesNotMatch(await today(), new RegExp(HEADLINE));
  // The next analysis knows about it.
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
});

test("what is left to do shows beside the analysis", async () => {
  await morning(0, { readiness: 75 });
  await analyse();
  await app.sql("update plan_days set done = true where day = $1", [day()]);
  const shown = await today();
  assert.match(shown, new RegExp(HEADLINE));
  assert.match(shown, /Ghi lại Strength A hôm nay/);
  assert.deepEqual(app.pageErrors, []);
});
