// Today gives one advice: what Claude wrote for another state of the owner makes way for what the app says now.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { day, eventually, openSheet, startApp } from "./app.mjs";

const HEADLINE = "Hồi tốt, tập đủ buổi tạ";
const FIELDS = ["readiness", "sleep_minutes", "hrv_ms", "resting_hr", "feeling"];
let app, page, key;

before(async () => {
  app = await startApp();
  ({ page } = await app.newDevice());
  await app.setUp(page);
  await app.open(page, "/settings");
  await (await openSheet(page, "Claude phân tích")).getByRole("button", { name: "Tạo mã kết nối" }).click();
  key = await page.getByLabel("Mã kết nối", { exact: true }).inputValue();
  // Nothing hard on the days before, or that alone would hold the weights.
  await app.sql("update plan_days set session = 'rest', manual = true, football = false where day in ($1, $2)", [day(-1), day(-2)]);
});
after(() => app?.close());

beforeEach(() => app.sql("update plan_days set session = 'strength_a', manual = true, football = false, done = false where day = $1", [day()]));

const call = (init) => fetch(`${app.base}/api/coach`, { ...init, headers: { authorization: `Bearer ${key}` } });
/** Claude reads the numbers and leaves its analysis. Returns what it read. */
async function analyse() {
  const read = await (await call()).json();
  const { status } = await call({ method: "PUT", body: JSON.stringify({ headline: HEADLINE, points: [{ tone: "act", text: "Squat tăng lên 85 kg." }] }) });
  assert.equal(status, 200);
  return read;
}
/** All that is known of one morning; what is left out is unknown. */
const morning = (ago, values) =>
  app.sql(
    `insert into daily_checkins (day, ${FIELDS.join(", ")}) values ($1, $2, $3, $4, $5, $6) on conflict (day) do update set ${FIELDS.map((field) => `${field} = excluded.${field}`).join(", ")}`,
    [day(-ago), ...FIELDS.map((field) => values[field] ?? null)],
  );
const text = async () => (await page.locator("main:visible").first().innerText()).replace(/\s+/g, " ");
const isShown = async () => (await text()).includes(HEADLINE);
async function today() {
  await app.open(page, "/");
  return text();
}

test("an analysis from before levels were kept is shown", async () => {
  await morning(0, { readiness: 62 });
  await app.sql("insert into analyses (day, session, headline, points) values ($1, 'strength_a', $2, '[]')", [day(), HEADLINE]);
  assert.match(await today(), new RegExp(HEADLINE));
});

test("saying one is tired takes the analysis away, taking that back brings it again", async () => {
  await morning(0, { readiness: 85, sleep_minutes: 450 });
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
  const tired = page.getByRole("button", { name: "Tôi thấy mệt" });
  await tired.click();
  await page.getByText("Tập nhẹ hơn lịch").waitFor();
  assert.equal(await eventually(isShown, false), false);
  await tired.click();
  await page.getByText("Tập đủ như lịch").waitFor();
  assert.equal(await eventually(isShown, true), true);
});

test("numbers that come in later only matter when they change the advice", async () => {
  await morning(0, {});
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
  await morning(0, { readiness: 92 });
  assert.match(await today(), new RegExp(HEADLINE));
  await morning(0, { readiness: 62 });
  assert.doesNotMatch(await today(), new RegExp(HEADLINE));
  // The next analysis knows about it.
  await analyse();
  assert.match(await today(), new RegExp(HEADLINE));
});

test("what is left to do shows beside the analysis", async () => {
  await morning(0, { readiness: 75 });
  await analyse();
  await app.sql("update plan_days set done = true where day = $1", [day()]);
  const shown = await today();
  assert.match(shown, new RegExp(HEADLINE));
  assert.match(shown, /Ghi lại Strength A hôm nay/);
  assert.deepEqual(app.pageErrors, []);
});

test("HRV and pulse that are both worse than usual hold the weights when there is no score", async () => {
  const off = { hrv_ms: 38, resting_hr: 61, sleep_minutes: 450 };
  for (let ago = 1; ago <= 13; ago += 1) await morning(ago, { hrv_ms: 60 + [0, 6, -6, 3, -3][ago % 5], resting_hr: 52 + [0, -2, 2, 1, -1][ago % 5] });
  await morning(0, off);
  const early = await today();
  assert.doesNotMatch(early, /Thường \d/);
  assert.match(early, /Tập đủ như lịch/);

  await morning(14, { hrv_ms: 60, resting_hr: 52 });
  const shown = await today();
  assert.match(shown, /61 bpm Thường 50–54/);
  assert.match(shown, /38 ms Thường 54–67/);
  assert.match(shown, /Tập như lịch, không tăng tạ\. .* HRV thấp và nhịp tim nghỉ cao hơn thường lệ/);
  // The session's own page and Claude get the same level.
  await app.open(page, `/workouts/strength_a?day=${day()}`);
  assert.match(await text(), /Tập như lịch, không tăng tạ/);
  assert.equal((await analyse()).appToday.advice.level, "steady");

  // The watch's score already has both in it.
  await morning(0, { ...off, readiness: 88 });
  assert.match(await today(), /Tập đủ như lịch/);
});

test("a hard session beside the plan holds the next one back, on every page", async () => {
  await morning(0, { readiness: 85, sleep_minutes: 450 });
  const sport = (hard) =>
    app.sql(
      `insert into activities (day, session, start_time, duration_minutes, avg_hr, zone3_minutes, zone4_minutes, zone5_minutes, source)
       values ($1, 'zone2', '19:00', 80, 155, $2, 0, 0, 'screenshot')
       on conflict (day, session) do update set zone3_minutes = excluded.zone3_minutes`,
      [day(-1), hard],
    );
  await app.sql("update plan_days set session = 'football', football = true where day = $1", [day()]);
  await sport(11);
  assert.match(await today(), /Tập đủ như lịch/);
  await sport(40);
  const shown = await today();
  assert.match(shown, /Chân chưa hồi hết sau buổi nặng/);
  assert.match(shown, /Tập như lịch, giữ sức một chút/);
  await app.open(page, `/workouts/football?day=${day()}`);
  assert.match(await text(), /Tập như lịch, giữ sức một chút/);
  // A real match: nothing on its page is about the treadmill.
  assert.match(await text(), /75–90 phút, trên sân, rất nặng/);
  assert.doesNotMatch(await text(), /Vùng nhịp tim|Chạy mô phỏng trận/);
  assert.equal((await analyse()).appToday.advice.level, "steady");

  // A match two days ago, on a day the plan had for something else: two hard days in a row hold the weights too.
  await app.sql("update plan_days set session = 'strength_a', football = false where day = $1", [day()]);
  assert.match(await today(), /Tập đủ như lịch/);
  await app.sql("insert into activities (day, session, start_time, duration_minutes, source) values ($1, 'football', '19:00', 60, 'manual')", [day(-2)]);
  assert.match(await today(), /Tập như lịch, không tăng tạ\. .* Hai ngày liền tập nặng/);
  await app.open(page, `/workouts/strength_a?day=${day()}`);
  assert.match(await text(), /Tập như lịch, không tăng tạ\. .* Hai ngày liền tập nặng/);
  await app.sql("update activities set day = day - 90");
});

/** The plan's reminder is about days of one week, so a match on Monday is not in Sunday's. */
const isSunday = new Date(`${day()}T00:00:00Z`).getUTCDay() === 0;
const planTomorrow = (session) =>
  app.sql("insert into plan_days (day, session, manual, football) values ($1, $2, true, $2 = 'football') on conflict (day) do update set session = excluded.session, manual = true, football = excluded.football, busy = false", [day(1), session]);

test("the day before a match every page asks for the same number of reps left with the legs", async () => {
  await planTomorrow("football");
  // Known before the numbers of this morning are in.
  await morning(0, {});
  assert.match(await today(), /Giữ sức cho chân\. Bài chân dừng khi còn làm thêm được 3 lần/);
  await morning(0, { readiness: 85 });
  for (const path of ["/", `/workouts/strength_a?day=${day()}`]) {
    await app.open(page, path);
    assert.match(await text(), /2–3 lần, bài chân 3 lần\. Sẵn sàng 85 · Mai có buổi nặng/, path);
  }
  assert.match((await analyse()).appToday.advice.text, /bài chân 3 lần/);
  await app.open(page, "/plan");
  assert.equal((await text()).includes("hôm sau có buổi nặng, tập chân dừng khi còn 3 lần"), !isSunday);

  await planTomorrow("rest");
  assert.doesNotMatch(await today(), /bài chân/i);
});

test("pain that lasts sends the owner to a doctor, on every page", async () => {
  const pain = { readiness: 85, feeling: "pain" };
  for (const ago of [0, 1]) await morning(ago, pain);
  assert.match(await today(), /Sưng to hoặc không trụ được chân thì đi khám ngay/);
  // Nothing was said two days ago.
  await morning(3, pain);
  assert.match(await today(), /Đã đau 4 ngày, nên đi khám/);
  await app.open(page, `/workouts/strength_a?day=${day()}`);
  assert.match(await text(), /Đã đau 4 ngày, nên đi khám/);
  for (const ago of [1, 3]) await morning(ago, {});
});

const top = async (target) => (await target.boundingBox()).y;
const link = (name) => page.locator("main:visible").getByRole("link", { name });
const button = (name) => page.locator("main:visible").getByRole("button", { name, exact: true });

test("with pain the main button does what the advice says", async () => {
  await morning(0, { readiness: 75, feeling: "pain" });
  await today();
  assert.ok((await top(button("Đổi hôm nay sang Zone 2"))) < (await top(link("Mở buổi tập"))));

  await app.sql("update plan_days set session = 'football', football = true where day = $1", [day()]);
  await today();
  assert.equal(await button("Hôm nay tôi nghỉ").count(), 1);
  assert.ok((await top(button("Hôm nay tôi nghỉ"))) < (await top(link("Xem giáo án"))));

  await morning(0, { readiness: 75 });
  await today();
  assert.equal(await button("Đổi hôm nay sang Zone 2").count(), 0);
});

test("the way into the session comes right under the advice", async () => {
  await morning(0, { readiness: 85 });
  await today();
  const start = await top(link("Mở buổi tập"));
  assert.ok((await top(page.getByText("Tập đủ như lịch"))) < start);
  assert.ok(start < (await top(button("Tôi thấy mệt"))));
  assert.ok((await top(button("Tôi thấy mệt"))) < (await top(page.getByRole("list", { name: "Bài tập trong buổi" }))));
});

test("the one place for pictures is a card until the numbers are in, and beside the title after that", async () => {
  await app.sql("update plan_days set session = 'football', football = true where day = $1", [day()]);
  const pictures = page.locator("main:visible label:has(input[type=file])");
  await morning(0, { readiness: 75 });
  assert.match(await today(), /Tập xong thì gửi ảnh ở nút “Thêm ảnh”/);
  assert.equal(await pictures.innerText(), "Thêm ảnh");
  assert.ok((await top(pictures)) < (await top(page.getByRole("heading", { name: "Lịch hôm nay" }))));

  await app.sql("update daily_checkins set day = $2 where day = $1", [day(), day(-60)]);
  assert.doesNotMatch(await today(), /“Thêm ảnh”/);
  assert.equal(await pictures.innerText(), "Chọn ảnh Huawei Health");
  assert.ok((await top(pictures)) < (await top(link("Xem giáo án"))));
});

test("a session is finished once its lifts are done, not with its first set", async () => {
  await morning(0, { readiness: 85 });
  const log = (exercise, minutesAgo) =>
    app.sql("insert into exercise_logs (day, session, exercise, sets) values ($1, 'strength_a', $2, $3) on conflict (day, exercise) do update set sets = excluded.sets", [
      day(),
      exercise,
      JSON.stringify([{ kg: 60, amount: 8, at: new Date(Date.now() - minutesAgo * 60_000).toISOString() }]),
    ]);
  const more = link("Xem và ghi tiếp");
  const isMain = async () => (await more.getAttribute("class")).includes("bg-action");
  await app.sql("update plan_days set done = true where day = $1", [day()]);

  await log("back-squat", 2);
  assert.match(await today(), /Đang tập · 1\/\d bài/);
  assert.equal(await isMain(), true);
  assert.equal(await button("Hôm nay tôi nghỉ").count(), 0);

  // The rest was left out: nobody rests for an hour.
  await log("back-squat", 60);
  assert.match(await today(), /Đã tập xong · 1 bài, 1 hiệp/);
  assert.equal(await isMain(), false);
  assert.equal(await page.getByText("60 kg").first().isVisible(), false);
  await page.getByText("Đã tập xong").click();
  await page.getByText("60 kg").first().waitFor();
  await app.sql("update exercise_logs set day = day - 700");
});

test("in the light week everything asks for the same number of reps left", async () => {
  await morning(0, { readiness: 95 });
  // After weeks without training the cycle would start over.
  await app.sql("insert into activities (day, session, start_time, duration_minutes, source) values ($1, 'zone2', '07:00', 30, 'manual')", [day(-4)]);
  await today();
  const anchor = await app.sql("select value from app_state where key = 'cycle_anchor'");
  const monday = new Date(`${day()}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - 28);
  await app.sql("update app_state set value = $1 where key = 'cycle_anchor'", [monday.toISOString().slice(0, 10)]);
  await planTomorrow("football");
  for (const path of ["/", `/workouts/strength_a?day=${day()}`]) {
    await app.open(page, path);
    const shown = await text();
    // Today leaves that to the advice.
    if (path !== "/") assert.match(shown, /còn 4 lần/, path);
    assert.match(shown, /Tuần nhẹ: dừng khi còn làm thêm được 4 lần/, path);
    assert.doesNotMatch(shown, /2–3 lần|còn 3 lần/, path);
  }
  await app.open(page, "/plan");
  assert.equal((await text()).includes("tập chân dừng khi còn 4 lần"), !isSunday);
  assert.doesNotMatch(await text(), /còn 3 lần/);
  await planTomorrow("rest");
  await app.sql("update app_state set value = $1 where key = 'cycle_anchor'", [anchor]);
});
