// The address the schedule calls every hour, once a secret closes it off.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApp } from "./app.mjs";

const SECRET = "only-for-tests";
let app;

const call = async (headers = {}) => (await fetch(`${app.base}/api/reminders`, { headers })).status;

before(async () => {
  app = await startApp({ CRON_SECRET: SECRET });
});
after(() => app?.close());

test("only the schedule can call for reminders", async () => {
  assert.equal(await call(), 401);
  assert.equal(await call({ authorization: "Bearer something-else" }), 401);
  assert.equal(await call({ authorization: `Bearer ${SECRET}` }), 204);
});
