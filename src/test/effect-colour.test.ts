import { describe, expect, it } from "vitest";
import { effectColourPattern, shownColour } from "@/lib/frames";

describe("effect colour", () => {
  it("uses the member's colour when it is a valid #rrggbb", () => {
    expect(shownColour("#ff00aa", "#ffd84a")).toBe("#ff00aa");
  });
  it("falls back to the frame's own colour", () => {
    expect(shownColour(null, "#ffd84a")).toBe("#ffd84a");
    expect(shownColour(undefined, "#ffd84a")).toBe("#ffd84a");
    expect(shownColour("red; background:url(x)", "#ffd84a")).toBe("#ffd84a");
  });
  it("matches what the database accepts", () => {
    expect(effectColourPattern.test("#a1b2c3")).toBe(true);
    expect(effectColourPattern.test("#A1B2C3")).toBe(false);
    expect(effectColourPattern.test("#abc")).toBe(false);
  });
});
