import { describe, expect, it } from "vitest";
import { planEnd } from "@/lib/admin-plans.functions";

describe("Plans given by an administrator", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  it("ends after the chosen time", () => {
    expect(planEnd("1m", now)).toBe("2027-01-11T12:00:00.000Z");
    expect(planEnd("3m", now)).toBe("2027-03-11T12:00:00.000Z");
    expect(planEnd("12m", now)).toBe("2027-12-11T12:00:00.000Z");
  });
  it("never ends when given for good", () => {
    expect(planEnd("forever", now)).toBeNull();
  });
});
