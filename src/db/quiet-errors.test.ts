import { inspect } from "node:util";
import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { quietQueryErrors } from "./quiet-errors";

const failure = (code: string, message: string) =>
  new DrizzleQueryError("insert into daily_checkins (resting_hr, note) values ($1, $2)", [57, "ghi chú riêng"], Object.assign(new Error(message), { code, detail: "Failing row contains (57, ghi chú riêng)." }));

describe("a printed query error", () => {
  quietQueryErrors();

  it("says what went wrong and where, without the values", () => {
    const printed = inspect(failure("23514", 'violates check constraint "resting_hr_range"'));
    expect(printed).toContain("23514");
    expect(printed).toContain("resting_hr_range");
    expect(printed).toContain("insert into daily_checkins");
    expect(printed).not.toContain("57");
    expect(printed).not.toContain("riêng");
  });

  it("leaves out a message that repeats the value", () => {
    expect(inspect(failure("22P02", 'invalid input syntax for type integer: "ghi chú riêng"'))).not.toContain("riêng");
  });

  it("stays quiet as the cause of another error", () => {
    expect(inspect(new Error("Save failed", { cause: failure("08006", "connection lost") }))).not.toContain("riêng");
  });
});
