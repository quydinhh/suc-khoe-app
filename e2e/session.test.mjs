// The session runs out while a screen is open, or is about to: nothing typed is lost and the app says what to do.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SignJWT, decodeJwt } from "jose";
import { day, eventually, openSheet, startApp } from "./app.mjs";

const SECRET = "only-for-tests-session-secret-0123456789";
const DAY_S = 24 * 60 * 60;
let app, page, context;

before(async () => {
  app = await startApp({ SESSION_SECRET: SECRET });
  ({ page, context } = await app.newDevice());
  await app.setUp(page);
});
after(() => app?.close());

const bar = () => page.getByRole("region", { name: "Đăng nhập lại" });
const firstSet = () => app.sql("select sets->0->>'kg', sets->0->>'amount' from exercise_logs where exercise = 'back-squat'");

async function signInAgain(password = app.password) {
  await bar().getByLabel("Mật khẩu").fill(password);
  await bar().getByRole("button", { name: "Đăng nhập" }).click();
}

async function cookieFor({ daysLeft, version = 1 }) {
  const value = await new SignJWT({ version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setExpirationTime(Math.floor(Date.now() / 1000) + daysLeft * DAY_S)
    .sign(new TextEncoder().encode(SECRET));
  await context.addCookies([{ name: "session", value, url: app.base, httpOnly: true, sameSite: "Lax" }]);
  return value;
}
const sessionCookie = async () => (await context.cookies()).find(({ name }) => name === "session")?.value;

test("a set finished after the session ran out waits on the phone and is sent after signing in", async () => {
  await app.open(page, `/workouts/strength_a?day=${day()}`);
  const logger = page.locator('[data-logger="back-squat"]').first();
  await logger.getByRole("textbox", { name: "Hiệp 1, số kí" }).fill("60");
  await logger.getByRole("textbox", { name: "Hiệp 1, số lần" }).fill("8");
  await context.clearCookies();
  await logger.getByRole("button", { name: "Xong hiệp 1" }).click();
  await logger.getByText("Đã cất trong máy, đăng nhập lại sẽ tự gửi.").waitFor();
  assert.equal(await firstSet(), "");

  await signInAgain("not-the-password");
  await bar().getByText("Mật khẩu không đúng.").waitFor();
  await signInAgain();
  await bar().waitFor({ state: "detached" });
  assert.match(await eventually(firstSet, "60 8"), /60.8/);
  assert.equal(new URL(page.url()).pathname, "/workouts/strength_a");
});

test("numbers typed before the session ran out are still there and can be saved", async () => {
  await app.open(page, "/checkin");
  await page.locator('input[name="sleepScore"]').fill("81");
  await context.clearCookies();
  const save = page.getByRole("button", { name: "Lưu", exact: true });
  await save.click();
  await page.getByText("Cần đăng nhập lại ở đầu màn hình").waitFor();
  assert.equal(await app.sql("select count(*) from daily_checkins"), "0");

  await signInAgain();
  await bar().waitFor({ state: "detached" });
  assert.equal(await page.locator('input[name="sleepScore"]').inputValue(), "81");
  await save.click();
  assert.equal(await eventually(() => app.sql("select sleep_score from daily_checkins"), "81"), "81");
});

test("after signing in again the tabs lead where they say", async () => {
  await app.open(page, "/settings");
  await context.clearCookies();
  const sheet = await openSheet(page, "Dữ liệu của bạn");
  await sheet.getByRole("button", { name: "Tải dữ liệu về máy" }).click();
  await sheet.getByText("Cần đăng nhập lại ở đầu màn hình").waitFor();
  await sheet.getByRole("button", { name: "Đóng" }).click();
  await signInAgain();
  await bar().waitFor({ state: "detached" });
  await page.getByRole("navigation").getByRole("link", { name: "Lịch tuần" }).click();
  await page.waitForURL(/\/plan$/);
  await page.getByRole("heading", { name: "Lịch tuần" }).waitFor();
});

test("the session is renewed in its last month, and only then", async () => {
  const early = await cookieFor({ daysLeft: 40 });
  await app.open(page, "/plan");
  assert.equal(await sessionCookie(), early);

  await cookieFor({ daysLeft: 20 });
  await app.open(page, "/plan");
  const days = (decodeJwt(await sessionCookie()).exp - Date.now() / 1000) / DAY_S;
  assert.ok(days > 89 && days <= 90, `${days} days left`);
});

test("a session that was ended on every device is not renewed", async () => {
  await app.open(page, "/settings");
  await (await openSheet(page, "Tài khoản")).getByRole("button", { name: "Đăng xuất mọi máy" }).click();
  await page.waitForURL(/login/);
  const ended = await cookieFor({ daysLeft: 20 });
  await page.goto(`${app.base}/plan`);
  await page.waitForURL(/login/);
  assert.equal(await sessionCookie(), ended);
});
