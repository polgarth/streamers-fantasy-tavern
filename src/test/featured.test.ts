import { describe, expect, it } from "vitest";
import { featuredFirst, featuredOrder } from "@/lib/featured";

const people = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, is_live: id === "e" }));

describe("featured streamers", () => {
  it("puts live streamers first", () => {
    expect(featuredOrder(people)[0]?.id).toBe("e");
  });
  it("keeps the same order within an hour and changes it between hours", () => {
    const at = (iso: string) =>
      featuredOrder(people, new Date(iso))
        .map((p) => p.id)
        .join("");
    expect(at("2026-12-05T10:05:00Z")).toBe(at("2026-12-05T10:55:00Z"));
    const hours = new Set(
      Array.from({ length: 12 }, (_, h) => at(`2026-12-05T${String(h).padStart(2, "0")}:30:00Z`)),
    );
    expect(hours.size).toBeGreaterThan(1);
  });
  it("lists featured streamers first in live lists, otherwise keeping the order", () => {
    const live = [
      { id: "x", is_live: true },
      { id: "y", is_live: true, featured: true },
      { id: "z", is_live: true },
    ];
    expect(featuredFirst(live).map((p) => p.id)).toEqual(["y", "x", "z"]);
  });
});
