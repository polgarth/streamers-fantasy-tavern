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
