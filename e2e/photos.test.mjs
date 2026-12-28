// Reading a watch screenshot happens in the browser. Without it every morning means typing.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, openSheet, startApp } from "./app.mjs";

let app, page;

/** Draws a screen laid out like the heart rate page of Huawei Health, plus a nap, with made-up numbers. */
async function drawHeartRate(date) {
  const [, month, dayOfMonth] = date.split("-").map(Number);
  const text = (content, x, y, size, side = "left") =>
    `<div style="position:absolute;white-space:nowrap;${side}:${x}px;top:${y}px;font-size:${size}px">${content}</div>`;
  const { page: canvas, context } = await app.newDevice();
  await canvas.setViewportSize({ width: 1290, height: 2796 });
  await canvas.setContent(
    `<body style="margin:0;background:#fff;color:#222;font-family:'Segoe UI','Noto Sans','DejaVu Sans',Arial,sans-serif">
      ${text("<b>Nhịp tim</b>", 52, 240, 60)}
      ${text(`Ngày ${dayOfMonth} tháng ${month} (Th 4)`, 88, 566, 42)}
      ${text("<b>52 - 131</b>", 88, 660, 72)}
      ${text("Phạm vi nhịp tim", 88, 1600, 42)}
      ${text("52-131 nhịp/phút", 84, 1600, 42, "right")}
      ${text("Nhịp tim khi nghỉ ngơi", 88, 1780, 42)}
      ${text("58 nhịp/phút", 84, 1780, 42, "right")}
      ${text("Giấc ngủ ngắn", 88, 1960, 42)}
      ${text("35 phút", 88, 2030, 42)}
    </body>`,
  );
  const picture = await canvas.screenshot();
  await context.close();
  return { name: "heart-rate.png", mimeType: "image/png", buffer: picture };
}

/** Draws the top of a workout picture shared from Huawei Health with made-up numbers. In dark mode, and without any training stress, as after an easy run. */
async function drawRun(date) {
  const [year, month, dayOfMonth] = date.split("-");
  const tile = (label, value) => `<div style="width:50%;margin-bottom:44px"><div style="font-size:23px;color:#b0b0b2">${label}</div><div style="font-size:40px;font-weight:700">${value}</div></div>`;
  const row = (label, value) => `<div style="display:flex;justify-content:space-between;margin:26px 0;font-size:25px"><span>${label}</span><span>${value}</span></div>`;
  const { page: canvas, context } = await app.newDevice();
  await canvas.setViewportSize({ width: 768, height: 1700 });
  await canvas.setContent(
    `<body style="margin:0;padding:60px;box-sizing:border-box;background:#37383a;color:#eee;font-family:'Segoe UI','Noto Sans','DejaVu Sans',Arial,sans-serif">
      <div style="font-size:28px">Chạy trong nhà</div>
      <div style="font-size:72px;font-weight:700">4,20 <span style="font-size:28px">km</span></div>
      <div style="text-align:right;font-size:24px;color:#7c7d7f;margin-bottom:40px">18:05 ${dayOfMonth}/${month}/${year}</div>
      <div style="display:flex;flex-wrap:wrap">
        ${tile("Thời lượng", "00:36:12")}${tile("Tổng lượng calo", "240 kcal")}
        ${tile("Nhịp tim trung bình", "112 nhịp/phút")}
      </div>
      ${row("Thời gian phục hồi", "3 giờ")}
      ${row("Kỵ khí nâng cao", "0 phút")}${row("Kỵ khí cơ bản", "0 phút")}${row("Ngưỡng lactate", "0 phút")}
      ${row("Ưa khí nâng cao", "0 phút")}${row("Ưa khí cơ bản", "0 phút")}
    </body>`,
  );
  const picture = await canvas.screenshot();
  await context.close();
  return { name: "run.png", mimeType: "image/png", buffer: picture };
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

const saved = () => app.sql("select day::text, resting_hr, nap_minutes from daily_checkins");

test("a screenshot is read without leaving the phone, and a tap on a number corrects it", async () => {
  const picture = await drawHeartRate(day());
  const sent = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(request.url());
  });

  await app.open(page, "/checkin");
  await page.locator('input[type="file"]').last().setInputFiles(picture);
  await page.getByRole("heading", { name: "Xem lại số" }).waitFor({ timeout: 40_000 });
  assert.deepEqual(sent, []);
  // Everything to compare with the picture is on one screen, and the form is out of the way.
  assert.deepEqual(await page.locator("main li button").allInnerTexts().then((texts) => texts.map((text) => text.replace(/\s+/g, " ")).sort()), ["Ngủ ngắn 0:35", "Nhịp tim nghỉ 58 bpm"]);
  assert.equal(await page.locator('input[name="restingHr"]').isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), true);

  const sheet = await openSheet(page, /Nhịp tim nghỉ/);
  const pulse = sheet.getByRole("spinbutton", { name: "Nhịp tim nghỉ" });
  assert.equal(await pulse.evaluate((input) => input === document.activeElement), true);
  assert.equal(await pulse.inputValue(), "58");
  await pulse.fill("57");
  await sheet.getByRole("button", { name: "Xong" }).click();
  await page.getByRole("button", { name: /Nhịp tim nghỉ\s*57/ }).waitFor();
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  assert.equal(await saved(), `${day()} 57 35`);
  await page.locator("main:visible div", { hasText: /^Ngủ ngắn35 phút$/ }).first().waitFor();
});

test("one more picture goes in at the top of Today and is saved with one tap", async () => {
  const add = page.locator("main:visible label:visible:has(input[type=file])");
  assert.equal(await add.innerText(), "Thêm ảnh");
  assert.ok((await add.boundingBox()).y < 160);
  await add.locator('input[type="file"]').setInputFiles(await drawHeartRate(day()));
  await page.waitForURL(/checkin/, { timeout: 40_000 });
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  assert.equal(await saved(), `${day()} 58 35`);

  // Coming back to correct something is not another look at that picture.
  await page.locator("main:visible").getByRole("link", { name: "Sửa số liệu" }).click();
  await page.waitForURL(/checkin/);
  await page.locator('main:visible input[name="restingHr"]:visible').waitFor();
  assert.equal(await page.locator('main:visible input[name="restingHr"]:visible').inputValue(), "58");
});

test("a run is rated by its heart rate, and sent again it keeps the owner's own answer", async () => {
  const picture = await drawRun(day());
  const send = async (path) => {
    await app.open(page, path);
    await page.locator('main:visible input[type="file"]').last().setInputFiles(picture);
    await page.locator('input[name="source"][value="screenshot"]').waitFor({ state: "attached", timeout: 40_000 });
  };
  const rated = () => page.locator('fieldset:has-text("Mức nặng") input:checked').inputValue();
  const run = () => app.sql("select start_time::text, duration_minutes, avg_hr, recovery_hours, zone4_minutes, effort from activities");

  // Picked where the morning's pictures go, it still ends up as a run.
  await send("/checkin");
  assert.equal(new URL(page.url()).pathname, "/activity");
  assert.equal(await rated(), "3");
  // What the picture does not show is not left as an empty box that looks like a mistake.
  await page.getByText("Tất cả số liệu").click();
  await page.getByText("Không thấy trong ảnh: căng thẳng ưa khí, căng thẳng kỵ khí,").waitFor();
  await page.getByText("Gần như cả buổi nhịp tim thấp hơn vùng nhẹ nhất.").waitFor();

  await page.locator('label:has(input[value="match_sim"])').click();
  await page.locator('label:has(input[value="5"])').click();
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.getByRole("status").filter({ hasText: "Đã lưu" }).waitFor();
  assert.equal(await run(), "18:05:00 36 112 3 0 5");

  await send("/activity");
  assert.equal(await rated(), "3");
  await page.locator('label:has(input[value="match_sim"])').click();
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.getByRole("status").filter({ hasText: "Đã lưu" }).waitFor();
  assert.equal(await run(), "18:05:00 36 112 3 0 5");
});

test("a morning and a run picked together are saved one after the other", async () => {
  await app.sql("delete from activities");
  await app.sql("delete from daily_checkins");
  await app.open(page, "/checkin");
  await page.locator('main:visible input[type="file"]').last().setInputFiles([await drawHeartRate(day()), await drawRun(day())]);
  await page.getByText("Trong ảnh còn 1 buổi tập.").waitFor({ timeout: 60_000 });
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(/activity/);
  assert.equal(await saved(), `${day()} 58 35`);
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.getByRole("status").filter({ hasText: "Đã lưu" }).waitFor();
  assert.equal(await app.sql("select duration_minutes from activities"), "36");
});

test("all data can be downloaded as one file", async () => {
  await app.open(page, "/settings");
  const download = page.waitForEvent("download");
  await (await openSheet(page, "Dữ liệu của bạn")).getByRole("button", { name: "Tải dữ liệu về máy" }).click();
  const chunks = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk);
  const file = Buffer.concat(chunks).toString("utf8");
  assert.match(file, /"restingHr": ?58/);
  assert.doesNotMatch(file, /password|secret/i);
  assert.deepEqual(app.pageErrors, []);
});
