// The treadmill run: what to set on the machine is on the screen, and the run survives leaving the app.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

let app, page;
const running = () => page.getByRole("dialog", { name: "Đang chạy" });

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

test("another run can be chosen, and the button under the thumb starts that one", async () => {
  await app.open(page, `/workouts/match_sim?day=${day()}`);
  const main = page.locator("main:visible");
  await main.getByRole("heading", { name: "Biến tốc", level: 2 }).waitFor();
  await main.getByText("Đổi bài khác").click();
  await main.getByRole("button", { name: /^Chạy dốc/ }).click();
  await main.getByRole("heading", { name: "Chạy dốc", level: 2 }).waitFor();
  await main.getByText("Độ dốc").waitFor();
  await page.getByRole("button", { name: "Bắt đầu chạy" }).click();
  await running().getByText("Đi bộ").first().waitFor();
});

test("a run goes on after the app was closed, and a paused one can be ended", async () => {
  await running().getByRole("button", { name: "Qua đoạn" }).click();
  await running().getByText("Chạy nhẹ", { exact: true }).waitFor();
  await app.open(page, "/");
  await running().getByText("Chạy nhẹ", { exact: true }).waitFor();

  const speed = async () => Number((await running().getByText(/^\d+(,5)?$/).first().innerText()).replace(",", "."));
  const from = await speed();
  await running().getByRole("button", { name: "Tăng tốc độ Chạy nhẹ" }).click();
  assert.equal(await speed(), from + 0.5);

  await running().getByRole("button", { name: "Tạm dừng" }).click();
  await running().getByRole("button", { name: "Kết thúc buổi chạy" }).click();
  await running().waitFor({ state: "detached" });
  assert.deepEqual(app.pageErrors, []);
});
