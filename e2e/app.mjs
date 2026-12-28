// Runs the built app on an empty local database and opens it in a browser.
// All numbers in these tests are made up. This repo is public: keep real ones out.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

const PORT = Number(process.env.E2E_PORT ?? 3199);
const PATIENCE_MS = 10_000;
const PASSWORD = "only-for-tests-123";
export const PHONE = { width: 390, height: 844 };

/** The tests wipe their database, so it has to be a local one that says so in its name. */
function databaseUrl() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error("Set E2E_DATABASE_URL to a local database whose name ends in _e2e.");
  const { hostname, pathname } = new URL(url);
  if (!["localhost", "127.0.0.1"].includes(hostname) || !pathname.endsWith("_e2e")) {
    throw new Error("Refusing: E2E_DATABASE_URL must be on this machine and end in _e2e. The tests delete everything in it.");
  }
  return url;
}

function loadBrowsers() {
  try {
    return createRequire(import.meta.url)("playwright");
  } catch {
    throw new Error("Playwright is missing. See “Test trên trình duyệt” in README.md.");
  }
}

/** Waits until `read` gives `expected`, and returns the last value for the assertion. */
export async function eventually(read, expected) {
  let value = await read();
  for (const end = Date.now() + PATIENCE_MS; value !== expected && Date.now() < end; value = await read()) await sleep(100);
  return value;
}

/** Today in the app's time zone, moved by whole days. */
export function day(offset = 0) {
  const instant = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(instant);
}

/** The card of a day in the week that is shown, unfolded. */
export async function openDay(page, date) {
  const card = page.locator(`#day-${date}`);
  const isOpen = await card.locator("details").first().evaluate((details) => details.open);
  if (!isOpen) await card.locator("summary").first().click();
  return card;
}

/** Opens a row whose content comes up in a sheet, and returns the sheet. */
export async function openSheet(page, title) {
  await page.locator("main:visible").getByRole("button", { name: title }).click();
  return page.locator("dialog[open]");
}

/** Runs one of the project's scripts and returns its exit code and everything it printed. */
export function runScript(path, ...args) {
  return runScriptIn(".", path, ...args);
}

/** The same, with the migrations in `folder` instead of the project's own. */
export async function runScriptIn(folder, path, ...args) {
  const child = spawn(process.execPath, [resolve(path), ...args], { cwd: folder, env: { ...process.env, DATABASE_URL: databaseUrl() } });
  let printed = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (printed += chunk));
  const [code] = await once(child, "close");
  return { code, printed };
}

/** `settings` are environment variables on top of the usual ones. */
export async function startApp(settings = {}) {
  const url = databaseUrl();
  const { chromium } = loadBrowsers();
  // Empty strings win over .env.local, so the app makes its own keys.
  const env = { ...process.env, DATABASE_URL: url, SESSION_SECRET: "", SETUP_TOKEN: "", CRON_SECRET: "", APP_TIMEZONE: "Asia/Ho_Chi_Minh", ...settings };

  const pool = new pg.Pool({ connectionString: url, max: 2 });
  await pool.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public");
  const [code] = await once(spawn(process.execPath, ["scripts/migrate.mjs"], { env, stdio: ["ignore", "ignore", "inherit"] }), "exit");
  if (code !== 0) throw new Error("The migrations failed.");

  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
  let printed = "";
  for (const stream of [server.stdout, server.stderr]) stream.on("data", (chunk) => (printed += chunk));
  const base = `http://localhost:${PORT}`;
  const isUp = () => fetch(`${base}/api/health`).then((response) => response.ok, () => false);
  if (!(await eventually(isUp, true))) throw new Error("The app did not start. Run “npm run build” first.");

  const browser = await chromium.launch();
  /** What went wrong inside the pages, including anything the content policy blocked. */
  const pageErrors = [];

  /** A browser with cookies and storage of its own, like another phone. */
  async function newDevice() {
    const context = await browser.newContext({ viewport: PHONE });
    const page = await context.newPage();
    page.setDefaultTimeout(PATIENCE_MS);
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) pageErrors.push(message.text());
    });
    return { context, page };
  }

  return {
    base,
    password: PASSWORD,
    pageErrors,
    newDevice,
    /** Everything the server has printed so far. */
    serverLog: () => printed,
    /** Rows as arrays joined by spaces, one per line: short to compare. */
    async sql(query, values = []) {
      const { rows } = await pool.query({ text: query, values, rowMode: "array" });
      return rows.map((row) => row.join(" ")).join("\n");
    },
    /** Runs `statement` in a transaction that stays open until the returned function is called. */
    async hold(statement) {
      const client = await pool.connect();
      await client.query("begin");
      await client.query(statement);
      return async () => {
        await client.query("rollback");
        client.release();
      };
    },
    /** Opens a screen and waits until it reacts to taps. */
    async open(page, path) {
      await page.goto(base + path);
      await page.waitForLoadState("networkidle");
    },
    /** Sets the password on the first visit. */
    async setUp(page) {
      await page.goto(`${base}/setup`);
      await page.fill('input[name="password"]', PASSWORD);
      await page.fill('input[name="confirm"]', PASSWORD);
      await page.click('button[type="submit"]');
      await page.waitForURL(`${base}/`);
      await page.waitForLoadState("networkidle");
    },
    async signIn(page, password = PASSWORD) {
      await page.goto(`${base}/login`);
      await page.fill('input[name="password"]', password);
      await page.click('button[type="submit"]');
    },
    async close() {
      await browser.close();
      await pool.end();
      server.kill();
      await once(server, "exit");
    },
  };
}
