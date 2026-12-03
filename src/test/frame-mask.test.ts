import { describe, expect, it } from "vitest";
import { insideOfFrame } from "@/lib/frame-mask";

function frame(size: number, draw: (x: number, y: number) => boolean) {
  const alpha = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) alpha[y * size + x] = draw(x, y) ? 255 : 0;
  return alpha;
}

describe("inside of a frame", () => {
  it("fills a square frame's inside, corners included, and stops at the frame", () => {
    const alpha = frame(40, (x, y) => x < 6 || y < 6 || x > 33 || y > 33);
    const inside = insideOfFrame(alpha, 40, 40, 0)!;
    expect(inside[7 * 40 + 7]).toBe(1); // inner corner
    expect(inside[3 * 40 + 3]).toBe(0); // the frame itself
  });
  it("tucks slightly under the frame's inner edge", () => {
    const alpha = frame(40, (x, y) => x < 6 || y < 6 || x > 33 || y > 33);
    const inside = insideOfFrame(alpha, 40, 40, 2)!;
    expect(inside[20 * 40 + 4]).toBe(1);
    expect(inside[20 * 40 + 3]).toBe(0);
  });
  it("gives up when the frame has a gap to the outside", () => {
    const alpha = frame(40, (x, y) => (x < 6 || y < 6 || x > 33 || y > 33) && !(y > 15 && y < 20 && x < 6));
    expect(insideOfFrame(alpha, 40, 40)).toBeNull();
  });
});
