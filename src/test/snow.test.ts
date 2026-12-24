import { describe, expect, it } from "vitest";
import { flakeCount, isSnowSeason } from "@/lib/snow";

describe("Falling snow", () => {
  it("falls from 20 December to 6 January", () => {
    expect(isSnowSeason(new Date(2026, 11, 19, 23, 59))).toBe(false);
    expect(isSnowSeason(new Date(2026, 11, 20))).toBe(true);
    expect(isSnowSeason(new Date(2027, 0, 1))).toBe(true);
    expect(isSnowSeason(new Date(2027, 0, 6, 23, 59))).toBe(true);
    expect(isSnowSeason(new Date(2027, 0, 7))).toBe(false);
    expect(isSnowSeason(new Date(2027, 6, 1))).toBe(false);
  });

  it("stays sparse on every screen", () => {
    expect(flakeCount(375, 667)).toBe(16);
    expect(flakeCount(3840, 2160)).toBe(70);
  });
});
