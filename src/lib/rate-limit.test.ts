import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("allows up to the limit, then blocks until the window ends", () => {
    const limiter = new RateLimiter(3, 60_000);
    const start = 1_000_000;
    expect(limiter.hit("a", start).allowed).toBe(true);
    expect(limiter.hit("a", start + 1).allowed).toBe(true);
    expect(limiter.hit("a", start + 2).allowed).toBe(true);

    const blocked = limiter.hit("a", start + 30_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(30);

    expect(limiter.hit("a", start + 60_000).allowed).toBe(true);
  });

  it("tracks keys independently and supports reset", () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.hit("a", 0).allowed).toBe(true);
    expect(limiter.hit("a", 1).allowed).toBe(false);
    expect(limiter.hit("b", 1).allowed).toBe(true);

    limiter.reset("a");
    expect(limiter.hit("a", 2).allowed).toBe(true);
  });
});
