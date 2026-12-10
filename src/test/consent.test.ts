import { describe, expect, it } from "vitest";
import { parseConsent } from "@/lib/consent";

describe("Cookie consent", () => {
  it("reads a saved choice", () => {
    expect(
      parseConsent(
        JSON.stringify({ version: 1, analytics: true, decidedAt: "2026-11-21T20:00:00.000Z" }),
      ),
    ).toEqual({ version: 1, analytics: true, decidedAt: "2026-11-21T20:00:00.000Z" });
  });

  it("asks again when nothing was saved, the value is broken or the banner changed", () => {
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent("not json")).toBeNull();
    expect(
      parseConsent(JSON.stringify({ version: 0, analytics: true, decidedAt: "2026-01-01" })),
    ).toBeNull();
    expect(
      parseConsent(JSON.stringify({ version: 1, analytics: "yes", decidedAt: "2026-01-01" })),
    ).toBeNull();
  });
});
