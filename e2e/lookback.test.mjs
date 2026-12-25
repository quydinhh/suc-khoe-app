// Looking back: whether the owner lasts longer, how regular the nights are, and what was saved a while ago.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

let app, page;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

const main = () => page.locator("main:visible").first();
const text = async () => (await main().innerText()).replace(/\s+/g, " ");

test("runs that get faster and matches that cover more ground show as progress", async () => {
  await app.open(page, "/progress");
  assert.doesNotMatch(await text(), /Tốc độ nhanh nhất khi chạy mô phỏng|Quãng đường mỗi phút trong trận/);
  const add = (ago, session, minutes, km, speed) =>
    app.sql("insert into activities (day, session, duration_minutes, distance_km, top_speed) values ($1, $2, $3, $4, $5)", [day(-ago), session, minutes, km, speed]);
  // Newest first: from 5.4 up to 6 km in an hour, and three kinds of run at two paces.
  for (let i = 0; i < 12; i += 1) await add(3 + i * 7, "football", 60, 5.4 + (11 - i) * 0.06, null);
  for (const [i, speed] of [15.5, 12, 11, 14, 12, 10].entries()) await add(5 + i * 14, "match_sim", 40, 5, speed);
  await app.open(page, "/progress");
  const shown = await text();
  assert.match(shown, /Tốc độ nhanh nhất khi chạy mô phỏng 15,5 km\/h Tăng 1,5 km\/h từ /);
  assert.match(shown, /Quãng đường mỗi phút trong trận \d+ m Tăng \d+ m/);
});

test("bedtimes on both sides of midnight are close together", async () => {
  for (let ago = 1; ago <= 8; ago += 1) await app.sql("insert into daily_checkins (day, bed_time) values ($1, $2)", [day(-ago), ago % 2 ? "23:40" : "00:20"]);
  await app.open(page, "/progress");
  assert.match(await text(), /Giờ đi ngủ 00:00 Thường lệch 21 phút/);
});

test("workouts from longer ago are one tap away", async () => {
  await app.open(page, "/progress");
  const workouts = main().locator('a[href*="/workouts/"]:visible');
  assert.equal(await workouts.count(), 8);
  await main().getByText("Xem thêm 10 buổi").click();
  assert.equal(await workouts.count(), 18);
});

test("what Claude said before can be read again", async () => {
  await app.sql("insert into analyses (day, headline, points) values ($1, 'Hôm qua ngủ ít', $2)", [day(-1), JSON.stringify([{ tone: "watch", text: "Ngủ 5 giờ." }])]);
  await app.open(page, "/");
  await main().getByText("6 ngày gần đây").click();
  await main().getByRole("link", { name: "Nhận xét của Claude" }).click();
  await main().getByText("Hôm qua ngủ ít").click();
  await main().getByText("Ngủ 5 giờ.").waitFor();
  assert.equal(await page.locator('nav a[aria-current="page"]').innerText(), "Hôm nay");
});

test("the weight has one place to go", async () => {
  await app.open(page, "/settings");
  assert.equal(await main().locator('input[name="kg"]').count(), 0);
  await main().getByRole("link", { name: "Nhập cân nặng ở Tiến bộ" }).click();
  await main().locator('input[name="kg"]').waitFor();
  assert.deepEqual(app.pageErrors, []);
});
