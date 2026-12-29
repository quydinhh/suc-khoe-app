// Every screen with two months of made-up numbers, from a small phone to a wide desktop.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

const WIDTHS = [375, 430, 768, 1366, 1920];
const DAYS = 60;
let app, page;

async function addNumbers() {
  for (let ago = DAYS; ago > 0; ago--) {
    const date = day(-ago);
    await app.sql(
      `insert into daily_checkins (day, sleep_minutes, sleep_score, resting_hr, hrv_ms, readiness)
       values ($1, $2, $3, $4, $5, $6)`,
      [date, 380 + (ago % 9) * 12, 70 + (ago % 20), 52 + (ago % 6), 45 + (ago % 15), 65 + (ago % 25)],
    );
    if (ago % 7 === 1) {
      const sets = JSON.stringify([8, 8, 7].map((amount) => ({ kg: 60 + Math.floor((DAYS - ago) / 7) * 2.5, amount, at: null })));
      await app.sql("insert into exercise_logs (day, exercise, session, sets, rir) values ($1, 'back-squat', 'strength_a', $2, 2)", [date, sets]);
    }
    if (ago % 7 === 4) {
      await app.sql(
        `insert into activities (day, session, start_time, duration_minutes, distance_km, calories, avg_hr, max_hr)
         values ($1, 'football', '19:00', 65, 5.8, 640, 152, 184)`,
        [date],
      );
    }
  }
  await app.sql("insert into profile (name, birth_year, sex, height_cm, max_hr) values ('Minh', 1990, 'male', 180, 200)");
  for (let ago = DAYS; ago > 0; ago -= 7) await app.sql("insert into weigh_ins (day, kg) values ($1, $2)", [day(-ago), 80 + ago / 20]);
  // Worked out again from the numbers above.
  await app.sql("delete from app_state where key = 'cycle_anchor'");
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await addNumbers();
});
after(() => app?.close());

const screens = [
  "/",
  "/plan",
  "/progress",
  "/progress/training",
  "/progress/history",
  "/progress/sleep",
  "/progress/hrv",
  "/progress/heart",
  "/exercises",
  "/exercises/overhead-cable-triceps",
  "/analyses",
  "/settings",
  "/checkin",
  "/activity",
  `/workouts/strength_a?day=${day()}`,
  `/workouts/match_sim?day=${day()}`,
  `/workouts/football?day=${day(-4)}`,
];

for (const path of screens) {
  test(`${path.split("?")[0]} fits every width`, async () => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await app.open(page, path);
      await page.locator("main h1, main h2").first().waitFor();
      const content = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(content <= width, `${content} px of content at ${width} px`);
    }
    // What iOS takes the colour of its status bar from, and only then leaves the page below it sharp.
    const strip = await page.locator("[data-status-bar]").evaluate((bar) => {
      const { top, width, height } = bar.getBoundingClientRect();
      const { position, backgroundColor, zIndex } = getComputedStyle(bar);
      return { top, isWide: width === innerWidth, isHigh: height > 10, position, backgroundColor, zIndex };
    });
    assert.deepEqual(strip, { top: 0, isWide: true, isHigh: true, position: "fixed", backgroundColor: "rgb(15, 26, 29)", zIndex: "40" });
    assert.deepEqual(app.pageErrors, []);
  });
}

test("an exercise opened from a guide leads back to it", async () => {
  const main = () => page.locator("main:visible");
  /** Taps a link and waits for the screen it leads to. */
  const go = async (link, title) => {
    await main().getByRole("link", { name: link }).click();
    await main().getByRole("heading", { name: title, level: 1 }).waitFor();
  };
  await app.open(page, "/exercises");
  await go("Strength B", "Strength B");
  await go("Hip Thrust", "Hip Thrust");
  await go("Back Extension", "Back Extension");
  await go("Strength B", "Strength B");
  await go("Giáo án", "Giáo án và bài tập");
});

test("phones keep exercise pictures, and ask again for everything that has to match the code", async () => {
  const headers = async (path) => (await fetch(`${app.base}${path}`)).headers;
  const picture = await headers("/exercises/back-squat.webp");
  assert.equal(picture.get("cache-control"), "public, max-age=604800");
  assert.ok(picture.get("content-security-policy"));
  for (const path of ["/ocr/worker.min.js", "/sw.js", "/coach-sw.js"]) assert.match((await headers(path)).get("cache-control"), /max-age=0|no-cache/, path);
});
