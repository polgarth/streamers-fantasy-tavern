import { describe, expect, it } from "vitest";
import { sidesAndTop } from "@/components/community/FrameFire";

describe("flames and smoke stay off the bottom of the frame", () => {
  it("keeps the sides and top and drops the bottom arc", () => {
    // 36 points clockwise from the right, y pointing down: index 9 is the bottom.
    const ring = Array.from({ length: 36 }, (_, index) => {
      const angle = (index / 36) * Math.PI * 2;
      return { x: 0.5 + Math.cos(angle) * 0.4, y: 0.5 + Math.sin(angle) * 0.4 };
    });
    const kept = sidesAndTop(ring);
    expect(kept).toContain(0); // right side
    expect(kept).toContain(18); // left side
    expect(kept).toContain(27); // top
    expect(kept).not.toContain(9); // bottom
    for (const index of kept) expect(ring[index]!.y).toBeLessThan(0.5 + 0.4 * Math.sin((40 / 180) * Math.PI) + 1e-9);
  });
});

describe("fireplace heat along the frame", () => {
  it("never goes out, never exceeds full, and differs from place to place and over time", async () => {
    const { heatAt } = await import("@/components/community/FrameFire");
    const phases = [0.3, 1.7, 4.1] as const;
    const samples = [];
    for (let place = 0; place < 1; place += 0.05) for (let second = 0; second < 10; second += 0.5) samples.push(heatAt(place, second, phases));
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0.2);
    expect(Math.max(...samples)).toBeLessThanOrEqual(1);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(0.4);
    expect(heatAt(0.1, 2, phases)).not.toBeCloseTo(heatAt(0.1, 4, phases), 2);
  });
});
