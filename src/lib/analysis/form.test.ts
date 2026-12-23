import { describe, expect, it } from "vitest";
import { analysisSchema } from "./form";

const point = { tone: "act", text: "Ngủ trước 23 giờ." };

describe("analysis input", () => {
  it("accepts a headline with one to three points", () => {
    expect(analysisSchema.parse({ headline: " Hồi phục tốt ", points: [point] })).toEqual({ headline: "Hồi phục tốt", points: [point] });
  });

  it("refuses anything too long to read at a glance", () => {
    expect(analysisSchema.safeParse({ headline: "a".repeat(91), points: [point] }).success).toBe(false);
    expect(analysisSchema.safeParse({ headline: "a", points: Array(4).fill(point) }).success).toBe(false);
    expect(analysisSchema.safeParse({ headline: "a", points: [{ ...point, text: "a".repeat(161) }] }).success).toBe(false);
    expect(analysisSchema.safeParse({ headline: "a", points: [] }).success).toBe(false);
  });
});
