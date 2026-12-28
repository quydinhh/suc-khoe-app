// Looking back: whether the owner lasts longer, how regular the nights are, and what was saved a while ago.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, openSheet, startApp } from "./app.mjs";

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
  await app.open(page, "/progress/training");
  assert.doesNotMatch(await text(), /Tốc độ nhanh nhất khi chạy mô phỏng|Quãng đường mỗi phút trong trận/);
  const add = (ago, session, minutes, km, speed) =>
    app.sql("insert into activities (day, session, duration_minutes, distance_km, top_speed) values ($1, $2, $3, $4, $5)", [day(-ago), session, minutes, km, speed]);
  // Newest first: from 5.4 up to 6 km in an hour, and three kinds of run at two paces.
  for (let i = 0; i < 12; i += 1) await add(3 + i * 7, "football", 60, 5.4 + (11 - i) * 0.06, null);
  for (const [i, speed] of [15.5, 12, 11, 14, 12, 10].entries()) await add(5 + i * 14, "match_sim", 40, 5, speed);
  await app.open(page, "/progress/training");
  const shown = await text();
  assert.match(shown, /Tốc độ nhanh nhất khi chạy mô phỏng Tăng 1,5 km\/h từ \S+ 15,5 km\/h/);
  assert.match(shown, /Quãng đường mỗi phút trong trận Tăng \d+ m \d+ m/);
});

test("bedtimes on both sides of midnight are close together", async () => {
  for (let ago = 1; ago <= 8; ago += 1) await app.sql("insert into daily_checkins (day, bed_time) values ($1, $2)", [day(-ago), ago % 2 ? "23:40" : "00:20"]);
  await app.open(page, "/progress");
  assert.match(await text(), /Giờ đi ngủ Thường lệch 21 phút 00:00/);
});

test("workouts from longer ago are one tap away", async () => {
  await app.open(page, "/progress/history");
  const workouts = main().locator('a[href*="/workouts/"]:visible');
  assert.equal(await main().locator("section:visible", { has: page.locator("h2") }).count(), 4, "weeks");
  assert.ok((await workouts.count()) < 10);
  await main().getByText(/^Xem thêm \d+ tuần$/).click();
  assert.equal(await workouts.count(), 18);

  await workouts.last().click();
  await page.waitForURL(/\/workouts\//);
  await main().getByRole("link", { name: "Lịch sử" }).click();
  await page.waitForURL(`${app.base}/progress/history`);
});

test("the parts of the progress tab are one screen to go back from", async () => {
  await app.open(page, "/plan");
  await page.locator("nav").getByRole("link", { name: "Tiến bộ" }).click();
  const parts = main().getByRole("navigation", { name: "Phần của Tiến bộ" });
  for (const [name, path] of [["Tập luyện", "/progress/training"], ["Lịch sử", "/progress/history"], ["Sức khỏe", "/progress"]]) {
    await parts.getByRole("link", { name }).click();
    await page.waitForURL(`${app.base}${path}`);
    assert.equal(await parts.locator('[aria-current="page"]').innerText(), name);
    assert.equal(await page.locator('nav a[aria-current="page"]').last().innerText(), "Tiến bộ");
  }
  await page.goBack();
  await page.waitForURL(`${app.base}/plan`);
});

test("a number of this morning opens to how it went, and any day of it can be read", async () => {
  await app.sql("delete from daily_checkins");
  for (let ago = 0; ago < 60; ago += 1) await app.sql("insert into daily_checkins (day, readiness, sleep_minutes, hrv_ms, resting_hr) values ($1, 80, 430, $2, 55)", [day(-ago), 50 + (ago % 10)]);
  await app.open(page, "/");
  await main().getByRole("link", { name: /^HRV/ }).click();
  await main().getByRole("heading", { name: "HRV", level: 1 }).waitFor();
  assert.match(await text(), /Hôm nay HRV 50 ms .*Hôm nay 50 ms/);
  assert.equal(await page.locator('nav a[aria-current="page"]').innerText(), "Hôm nay");

  const chart = main().getByRole("slider");
  await chart.press("ArrowLeft");
  assert.match(await chart.getAttribute("aria-valuetext"), /: 51 ms$/);
  // A finger near the left end reads the oldest day, 27 days ago.
  const { x, y, height } = await chart.boundingBox();
  await page.mouse.click(x + 2, y + height / 2);
  assert.match(await chart.getAttribute("aria-valuetext"), /: 57 ms$/);
  await main().getByRole("button", { name: "3 tháng" }).click();
  assert.match(await chart.getAttribute("aria-valuetext"), / – .*: 53 ms$/);

  await main().getByRole("link", { name: "Hôm nay", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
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

test("a weight noted in the settings is the one on the progress page", async () => {
  await app.open(page, "/settings");
  const sheet = await openSheet(page, "Cân nặng");
  await sheet.getByLabel("Cân nặng hôm nay (kg)").fill("80,4");
  await sheet.getByRole("button", { name: "Lưu cân" }).click();
  await sheet.getByText("Đã lưu 80,4 kg cho hôm nay.").waitFor();
  await app.open(page, "/progress");
  await main().getByRole("button", { name: /Cân nặng.*80,4 kg/ }).waitFor();
  assert.deepEqual(app.pageErrors, []);
});
