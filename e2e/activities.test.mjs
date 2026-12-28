// Matches and runs: entering, correcting, moving and deleting them.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { day, startApp } from "./app.mjs";

const TODAY = day();
const YESTERDAY = day(-1);
let app, page;

const activities = () => app.sql("select day::text, session, duration_minutes from activities order by day, session");
const planned = (date) => app.sql("select session, done from plan_days where day = $1", [date]);

async function openForm(date) {
  await app.open(page, `/activity?day=${date}&session=football`);
}

/** Fills the fields by name and saves. */
async function save(values) {
  for (const [name, value] of Object.entries(values)) await page.locator(`input[name="${name}"]`).fill(value);
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
}

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.sql("update plan_days set session = 'rest', football = false, manual = true where day >= $1", [YESTERDAY]);
});
after(() => app?.close());

test("a number with a thousands point is read the Vietnamese way", async () => {
  await openForm(TODAY);
  await save({ startTime: "18:00", durationMinutes: "70", calories: "1.240" });
  await page.waitForURL(/workouts\/football/);
  assert.equal(await app.sql("select calories from activities"), "1240");
  assert.equal(await planned(TODAY), "football true");
});

test("a second match on the same day asks before it replaces the first", async () => {
  await openForm(YESTERDAY);
  await save({ startTime: "19:00", durationMinutes: "50" });
  await page.waitForURL(/workouts\/football/);

  await openForm(YESTERDAY);
  await save({ day: TODAY });
  await page.getByRole("alert").filter({ hasText: "70 phút lúc 18:00" }).waitFor();
  assert.equal(await activities(), `${YESTERDAY} football 50\n${TODAY} football 70`);

  await page.getByRole("button", { name: "Vẫn lưu" }).click();
  await page.waitForURL(new RegExp(`day=${TODAY}`));
  assert.equal(await activities(), `${TODAY} football 50`);
});

test("deleting takes two taps and takes the match off the plan", async () => {
  await openForm(TODAY);
  await page.getByRole("button", { name: "Xóa buổi này" }).click();
  await page.waitForTimeout(500);
  assert.equal(await activities(), `${TODAY} football 50`);

  await page.getByRole("button", { name: "Chạm lần nữa để xóa" }).click();
  await page.waitForURL(/workouts\/football/);
  assert.equal(await activities(), "");
  assert.match(await planned(TODAY), /false$/);
});

test("the same session saved as another kind changes its kind instead of counting twice", async () => {
  await app.open(page, `/activity?day=${YESTERDAY}&session=match_sim`);
  await save({ startTime: "06:15", durationMinutes: "40", avgHr: "150" });
  await page.waitForURL(/workouts\/match_sim/);

  await app.open(page, `/activity?day=${YESTERDAY}&session=zone2`);
  await save({ startTime: "06:15", durationMinutes: "41" });
  await page.getByText("Buổi lúc 06:15 đã lưu là").waitFor();
  assert.equal(await activities(), `${YESTERDAY} match_sim 40`);
  await page.getByRole("button", { name: "Vẫn lưu" }).click();
  await page.waitForURL(/workouts\/zone2/);
  assert.equal(await activities(), `${YESTERDAY} zone2 41`);
  assert.equal(await app.sql("select avg_hr from activities"), "150", "what the second form left empty stays");
  assert.equal(await planned(YESTERDAY), "zone2 true");
});

test("a session without a start whose answer gets lost is not asked about", async () => {
  await app.sql("delete from activities");
  await app.open(page, `/activity?day=${YESTERDAY}&session=zone2`);
  let sent = 0;
  await page.route("**/activity**", async (route) => {
    if (!(route.request().method() === "POST" && "next-action" in route.request().headers())) return route.continue();
    sent += 1;
    if (sent > 1) return route.continue();
    await route.fetch();
    return route.abort("connectionreset");
  });
  await save({ durationMinutes: "40", calories: "400" });
  await page.waitForURL(/workouts\/zone2/);
  assert.equal(sent, 2);
  await page.unrouteAll({ behavior: "ignoreErrors" });

  assert.equal(await activities(), `${YESTERDAY} zone2 40`);
  // Back to what the next test builds on.
  await app.sql("delete from activities");
  await app.sql("insert into activities (day, session, start_time, duration_minutes) values ($1, 'zone2', '06:15', 41)", [YESTERDAY]);
});

test("two sessions of a day that began at different times are both kept, without a question", async () => {
  await app.open(page, `/activity?day=${YESTERDAY}&session=match_sim`);
  await save({ startTime: "18:15", durationMinutes: "30" });
  await page.waitForURL(/workouts\/match_sim/);
  // Without a start there is nothing to compare.
  await app.open(page, `/activity?day=${YESTERDAY}&session=football`);
  await save({ durationMinutes: "50" });
  await page.waitForURL(/workouts\/football/);
  assert.equal(await activities(), `${YESTERDAY} football 50\n${YESTERDAY} match_sim 30\n${YESTERDAY} zone2 41`);
});

/** From the Today screen, the way the owner gets there. */
async function openByHand() {
  await app.open(page, "/");
  await page.getByRole("link", { name: "Nhập tay trận, chạy" }).click();
  await page.waitForURL(/\/activity/);
  await page.getByRole("button", { name: "Lưu buổi này" }).waitFor();
}
const chosen = () => page.locator('input[type="radio"]:checked').evaluateAll((inputs) => inputs.map((input) => input.value).join());
const plan = (session) => app.sql("update plan_days set session = $2, football = $3, manual = false, done = false where day = $1", [TODAY, session, session === "football"]);

test("by hand, today's planned run is saved as a run and not as a match", async () => {
  await app.sql("delete from activities");
  await plan("match_sim");
  await openByHand();
  assert.equal(await chosen(), "match_sim");
  await save({ startTime: "06:30", durationMinutes: "35" });
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await activities(), `${TODAY} match_sim 35`);
});

test("by hand is always a new session, so a match does not take the place of the run", async () => {
  await openByHand();
  assert.equal(await chosen(), "", "the planned one is recorded already");
  assert.equal(await page.locator('input[name="durationMinutes"]').inputValue(), "");
  await page.locator('label:has(input[value="football"])').click();
  await save({ startTime: "19:00", durationMinutes: "60" });
  await page.waitForURL(/workouts\/football/);
  assert.equal(await activities(), `${TODAY} football 60\n${TODAY} match_sim 35`);
});

test("without a run or match in the plan the kind has to be chosen", async () => {
  await app.sql("delete from activities");
  await plan("strength_a");
  await openByHand();
  assert.equal(await chosen(), "");
  await save({ startTime: "17:00", durationMinutes: "42" });
  await page.getByRole("alert").filter({ hasText: "Chọn loại buổi tập." }).waitFor();
  assert.equal(await activities(), "");
  assert.equal(await page.locator('input[name="durationMinutes"]').inputValue(), "42");
  await page.locator('label:has(input[value="zone2"])').click();
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.waitForURL(/workouts\/zone2/);
  assert.equal(await activities(), `${TODAY} zone2 42`);
});

test("the watch's zones say how hard it was until the owner does", async () => {
  await app.sql("delete from activities");
  const rated = () => page.locator('fieldset:has-text("Mức nặng") input:checked').evaluateAll((inputs) => inputs.map((input) => input.value).join());
  const effort = () => app.sql("select effort from activities");
  const edit = () => app.open(page, `/activity?day=${YESTERDAY}&session=match_sim`);
  const zones = { zone5Minutes: "2", zone4Minutes: "8", zone3Minutes: "6", zone2Minutes: "9" };

  await edit();
  assert.equal(await rated(), "");
  await save({ durationMinutes: "40", ...zones });
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await effort(), "7");
  await page.locator("main:visible span", { hasText: /^Mức nặng$/ }).last().waitFor();

  // A corrected number changes the estimate with it.
  await edit();
  assert.equal(await rated(), "7");
  await save({ zone4Minutes: "0", zone3Minutes: "1" });
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await effort(), "5");

  await edit();
  await page.locator('label:has(input[type="radio"][value="9"])').click();
  await save({});
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await effort(), "9");

  await edit();
  await save({ zone2Minutes: "0" });
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await effort(), "9");
});

test("a run saved as a match can be corrected and stays one session", async () => {
  await app.sql("delete from activities");
  await app.sql("insert into activities (day, session, start_time, duration_minutes) values ($1, 'football', '06:30', 35)", [YESTERDAY]);
  await app.open(page, `/activity?day=${YESTERDAY}&session=football`);
  assert.equal(await chosen(), "football");
  await page.locator('label:has(input[value="match_sim"])').click();
  await page.getByRole("button", { name: "Lưu buổi này" }).click();
  await page.waitForURL(/workouts\/match_sim/);
  assert.equal(await activities(), `${YESTERDAY} match_sim 35`);
  assert.deepEqual(app.pageErrors, []);
});
