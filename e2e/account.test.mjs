// Signing in and out, and what the app shows when something is missing or fails.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { openSheet, startApp } from "./app.mjs";

const NEW_PASSWORD = "also-only-for-tests-456";
let app, phone, laptop;

before(async () => {
  app = await startApp();
  phone = await app.newDevice();
  laptop = await app.newDevice();
  await app.setUp(phone.page);
  await app.signIn(laptop.page);
  await laptop.page.waitForURL(`${app.base}/`);
});
after(() => app?.close());

test("without a connection the app shows its own page and then goes on", async () => {
  const { page, context } = phone;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto(`${app.base}/progress`);
  await page.getByRole("heading", { name: "Đang mất mạng" }).waitFor();

  // The page hears about the connection and reloads by itself.
  await context.setOffline(false);
  await page.getByRole("heading", { name: "Tiến bộ" }).waitFor();
});

test("a page that fails says so, names no detail and can be tried again", async () => {
  const { page } = phone;
  await app.sql("alter table exercise_logs rename to moved_away");
  try {
    await page.goto(`${app.base}/progress/training`);
    await page.getByRole("heading", { name: "Chưa mở được trang này" }).waitFor();
    assert.doesNotMatch(await page.locator("body").innerText(), /exercise_logs|error/i);
  } finally {
    await app.sql("alter table moved_away rename to exercise_logs");
  }
  await page.getByRole("button", { name: "Thử lại" }).click();
  await page.getByText("Mức tạ từng bài").waitFor();
});

test("a database that does not answer is not taken for a sign-out", async () => {
  const { page } = phone;
  await app.sql("alter table app_state rename to moved_away");
  try {
    await page.goto(`${app.base}/plan`);
    await page.getByRole("heading", { name: "Chưa mở được trang này" }).waitFor();
    assert.equal(page.url(), `${app.base}/plan`);
  } finally {
    await app.sql("alter table moved_away rename to app_state");
  }
});

test("changing the password signs out every other device", async () => {
  const { page } = phone;
  await app.open(page, "/settings");
  const account = await openSheet(page, "Tài khoản");
  await account.getByRole("button", { name: "Đổi mật khẩu" }).click();
  await page.fill('input[name="current"]', app.password);
  await page.fill('input[name="password"]', NEW_PASSWORD);
  await page.fill('input[name="confirm"]', NEW_PASSWORD);
  await account.getByRole("button", { name: "Đổi mật khẩu" }).click();
  await page.getByText("Đã đổi mật khẩu").waitFor();

  await page.goto(`${app.base}/plan`);
  await page.getByRole("heading", { name: "Lịch tuần" }).waitFor();
  await laptop.page.goto(`${app.base}/plan`);
  await laptop.page.waitForURL(/login/);
});

test("signing out ends the session on every device", async () => {
  await app.signIn(laptop.page, app.password);
  await laptop.page.getByText("Mật khẩu không đúng").waitFor();
  await app.signIn(laptop.page, NEW_PASSWORD);
  await laptop.page.waitForURL(`${app.base}/`);

  await app.open(phone.page, "/settings");
  await (await openSheet(phone.page, "Tài khoản")).getByRole("button", { name: "Đăng xuất mọi máy" }).click();
  await phone.page.waitForURL(/login/);
  await laptop.page.goto(`${app.base}/plan`);
  await laptop.page.waitForURL(/login/);
});
