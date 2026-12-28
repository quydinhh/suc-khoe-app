// What the owner tells the app about themselves, their weight, and the zones that follow from it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, eventually, openSheet, startApp } from "./app.mjs";

let app, page;
const profile = () => app.sql("select concat_ws('|', name, birth_year, sex, height_cm, max_hr) from profile");
const weights = () => app.sql("select kg from weigh_ins order by day");

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

test("the profile is optional, saved once and kept", async () => {
  await app.open(page, "/settings");
  await openSheet(page, "Hồ sơ");
  await page.getByLabel("Tên").fill("Minh");
  await page.getByLabel("Chiều cao (cm)").fill("1,8");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await page.getByText("Chiều cao phải là số từ 120 đến 220.").waitFor();
  assert.equal(await page.getByLabel("Tên").inputValue(), "Minh");
  assert.equal(await profile(), "");

  await page.getByLabel("Chiều cao (cm)").fill("180");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await page.getByText("Đã lưu hồ sơ.").waitFor();
  assert.equal(await profile(), "Minh|180");

  await page.getByLabel("Năm sinh").fill("1990");
  await page.getByText("Nam", { exact: true }).click();
  await page.getByLabel("Nhịp tim tối đa trên đồng hồ").fill("139");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await page.getByText("lệch nhiều so với mức thường gặp").waitFor();
  assert.equal(await profile(), "Minh|180");
  await page.getByLabel("Nhịp tim tối đa trên đồng hồ").fill("200");
  await page.getByRole("button", { name: "Vẫn lưu" }).click();
  await eventually(profile, "Minh|1990|male|180|200");

  await app.open(page, "/settings");
  await openSheet(page, "Hồ sơ");
  assert.equal(await page.getByLabel("Năm sinh").inputValue(), "1990");
  assert.equal(await page.getByRole("radio", { name: "Nam" }).isChecked(), true);
  await app.open(page, "/");
  await page.getByText("Chào Minh").waitFor();
});

test("the easy zone is the one on the watch", async () => {
  await app.open(page, `/workouts/zone2?day=${day()}`);
  // Without a resting heart rate only a share of the highest one is left.
  await page.getByText("128–152").waitFor();
  for (const [ago, bpm] of [[1, 60], [2, 59], [3, 71]]) await app.sql("insert into daily_checkins (day, resting_hr) values ($1, $2)", [day(-ago), bpm]);
  await app.open(page, `/workouts/zone2?day=${day()}`);
  await page.getByText("143–163").waitFor();
  await page.getByText("Zone 2 là vùng “Ưa khí cơ bản” trên đồng hồ.").waitFor();
});

/** The weight is behind its row on the progress screen. */
async function openWeight() {
  await app.open(page, "/progress");
  await page.getByRole("button", { name: "Cân nặng" }).click();
}

test("weighing in takes one number", async () => {
  await openWeight();
  const kg = page.getByLabel("Cân nặng hôm nay (kg)");
  await kg.fill("8,04");
  await page.getByRole("button", { name: "Lưu cân" }).click();
  await page.getByText("Cân nặng phải là số từ 30 đến 250 kg.").waitFor();
  await kg.fill("80,4");
  await page.getByRole("button", { name: "Lưu cân" }).click();
  await page.getByText("Đã lưu 80,4 kg cho hôm nay.").waitFor();
  // A second time on the same day corrects the first.
  await kg.fill("80,1");
  await page.getByRole("button", { name: "Lưu cân" }).click();
  await page.getByText("Đã lưu 80,1 kg cho hôm nay.").waitFor();
  assert.equal(await weights(), "80.1");
  await app.open(page, "/settings");
  await openSheet(page, "Hồ sơ");
  await page.getByText("Khi nghỉ hoàn toàn, cơ thể dùng khoảng 1.750 kcal mỗi ngày (ước tính).").waitFor();
});

test("a weight sent again after midnight stays on the day of the form", async () => {
  await app.sql("delete from weigh_ins");
  await openWeight();
  const kg = page.getByLabel("Cân nặng hôm nay (kg)");
  // As if the form had been opened just before midnight.
  await page.locator('form:has(input[name="kg"]) input[name="day"]').evaluate((input, date) => (input.value = date), day(-1));
  await kg.fill("80,1");
  await page.getByRole("button", { name: "Lưu cân" }).click();
  assert.equal(await eventually(() => app.sql("select day::text, kg from weigh_ins"), `${day(-1)} 80.1`), `${day(-1)} 80.1`);
  await app.sql("update weigh_ins set day = $1", [day()]);
});

test("a weight far from the last one is asked about", async () => {
  await app.sql("delete from weigh_ins");
  await app.sql("insert into weigh_ins (day, kg) values ($1, 81.6), ($2, 80.8)", [day(-28), day(-14)]);
  await openWeight();
  await page.getByLabel("Cân nặng hôm nay (kg)").fill("90");
  await page.getByRole("button", { name: "Lưu cân" }).click();
  await page.getByText("là 80,8 kg, lệch 9,2 kg.").waitFor();
  await page.getByLabel("Cân nặng hôm nay (kg)").fill("80");
  await page.getByRole("button", { name: "Vẫn lưu" }).click();
  await page.getByText("Giảm 1,6 kg trong 28 ngày.").waitFor();
  assert.equal(await weights(), "81.6\n80.8\n80.0");
});

test("a lift with a standard bar is compared with the weight of that time", async () => {
  const sets = JSON.stringify([{ kg: 90, amount: 5, at: null }]);
  await app.sql("insert into exercise_logs (day, exercise, session, sets, rir) values ($1, 'back-squat', 'strength_a', $2, 1), ($1, 'barbell-curl', 'strength_a', $2, 1)", [day(-1), sets]);
  await app.open(page, "/progress/training");
  await page.getByText("Back Squat").first().click();
  await page.getByText(/nâng được tối đa một lần khoảng .* kg, bằng 1,4 lần cân nặng\./).waitFor();
  assert.equal(await page.getByText("lần cân nặng").count(), 1);
});

test("trends show averages of what is known, over four weeks or three months", async () => {
  const shown = async (path) => {
    await app.open(page, `/progress/${path}`);
    return (await page.locator("main:visible").innerText()).replace(/\s+/g, " ");
  };
  await app.sql("delete from daily_checkins");
  assert.match(await shown("sleep"), /Chưa có số hôm nay .*Cần thêm 7 sáng có số\./);

  // Seven hours of late, six before, and every third morning without a number. HRV is known only twice.
  for (let ago = 0; ago < 84; ago += 1) {
    if (ago % 3 === 2) continue;
    await app.sql("insert into daily_checkins (day, sleep_minutes, resting_hr, hrv_ms) values ($1, $2, $3, $4)", [day(-ago), ago < 28 ? 420 : 360, 60 + (ago % 2), ago < 2 ? 50 : null]);
  }
  assert.match(await shown("training"), /Buổi tập mỗi tuần Cần một tuần trọn vẹn –/);
  assert.match(await shown("heart"), /Chưa thay đổi rõ\. Thấp nhất 60 Trung bình 6[01] Cao nhất 61/);
  assert.match(await shown("hrv"), /50 ms .*Cần thêm 5 sáng có số\./);
  assert.match(await shown("sleep"), /Chưa thay đổi rõ\. Thấp nhất 7:00 Trung bình 7:00 Cao nhất 7:00/);

  const longer = page.getByRole("button", { name: "3 tháng" });
  await longer.click();
  assert.equal(await longer.getAttribute("aria-pressed"), "true");
  assert.match((await page.locator("main:visible").innerText()).replace(/\s+/g, " "), /Tăng .* Số liệu có từ \S+ Thấp nhất 6:00 Trung bình 6:20 Cao nhất 7:00/);
});

test("a weigh-in can be deleted", async () => {
  await openWeight();
  const remove = page.locator("dialog details").filter({ hasText: "80,8 kg" });
  await remove.locator("summary").click();
  await remove.getByRole("button", { name: "Xóa lần cân này" }).click();
  await remove.getByRole("button", { name: "Chạm lần nữa để xóa" }).click();
  await eventually(weights, "81.6\n80.0");
  assert.deepEqual(app.pageErrors, []);
});
