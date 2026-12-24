import { describe, expect, it } from "vitest";
import { isBackupDue } from "./backup";

describe("isBackupDue", () => {
  it("asks once a week, also when the last copy was made right after the last reminder", () => {
    expect(isBackupDue("2026-12-20", "2026-12-26")).toBe(false);
    expect(isBackupDue("2026-12-20", "2026-12-27")).toBe(true);
  });

  it("asks when there is no copy yet", () => {
    expect(isBackupDue(null, "2026-12-27")).toBe(true);
  });
});
