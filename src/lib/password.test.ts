import { describe, expect, it } from "vitest";
import { hashPassword, safeEqual, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(stored).not.toContain("correct horse battery");
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("correct horse batterz", stored)).toBe(false);
  });

  it("salts each hash", async () => {
    expect(await hashPassword("same-password")).not.toBe(await hashPassword("same-password"));
  });

  it("rejects malformed or tampered stored values instead of throwing", async () => {
    const stored = await hashPassword("some-password");
    const parts = stored.split("$");
    expect(await verifyPassword("some-password", "")).toBe(false);
    expect(await verifyPassword("some-password", "bcrypt$whatever")).toBe(false);
    expect(await verifyPassword("some-password", [...parts.slice(0, 5), "AAAA"].join("$"))).toBe(false);
    // An attacker-controlled work factor must not be honoured upwards.
    expect(await verifyPassword("some-password", ["scrypt", 2 ** 30, 8, 1, parts[4], parts[5]].join("$"))).toBe(false);
  });
});

describe("safeEqual", () => {
  it("compares strings by value", () => {
    expect(safeEqual("abc123", "abc123")).toBe(true);
    expect(safeEqual("abc123", "abc124")).toBe(false);
    expect(safeEqual("abc123", "abc1234")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});
