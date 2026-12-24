// Reading a watch screenshot happens in the browser. Without it every morning means typing.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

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

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

test("a screenshot fills the form without leaving the phone", async () => {
  const picture = await drawHeartRate(day());
  const sent = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(request.url());
  });

  await app.open(page, "/checkin");
  await page.locator('input[type="file"]').last().setInputFiles(picture);
  await page.getByRole("status").filter({ hasText: "Đã điền" }).waitFor({ timeout: 40_000 });
  assert.equal(await page.locator('input[name="restingHr"]').inputValue(), "58");
  assert.deepEqual(sent, []);

  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.waitForURL(`${app.base}/`);
  assert.equal(await app.sql("select day::text, resting_hr, nap_minutes from daily_checkins"), `${day()} 58 35`);
  await page.locator("dl", { hasText: "Ngủ ngắn" }).getByText("35 phút").waitFor();
});

test("all data can be downloaded as one file", async () => {
  await app.open(page, "/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải dữ liệu về máy" }).click();
  const chunks = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk);
  const file = Buffer.concat(chunks).toString("utf8");
  assert.match(file, /"restingHr": ?58/);
  assert.doesNotMatch(file, /password|secret/i);
  assert.deepEqual(app.pageErrors, []);
});
