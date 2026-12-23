import { describe, expect, it } from "vitest";
import { judge } from "./rate-limit";

describe("judge", () => {
  it("allows attempts up to and including the limit", () => {
    expect(judge(1, 60_000, 0, 3)).toEqual({ allowed: true, retryAfterSec: 0 });
    expect(judge(3, 60_000, 0, 3)).toEqual({ allowed: true, retryAfterSec: 0 });
  });

  it("blocks past the limit and says how long is left in the window", () => {
    expect(judge(4, 60_000, 30_000, 3)).toEqual({ allowed: false, retryAfterSec: 30 });
    expect(judge(9, 60_000, 59_500, 3)).toEqual({ allowed: false, retryAfterSec: 1 });
  });

  it("never reports a zero or negative wait for a blocked attempt", () => {
    expect(judge(4, 60_000, 60_000, 3).retryAfterSec).toBe(1);
  });
});
