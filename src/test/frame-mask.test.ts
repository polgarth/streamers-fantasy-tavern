import { describe, expect, it } from "vitest";
import { insideOfFrame, insideOfFrameClosingGaps } from "@/lib/frame-mask";

function frame(size: number, draw: (x: number, y: number) => boolean) {
  const alpha = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) alpha[y * size + x] = draw(x, y) ? 255 : 0;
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
    const alpha = frame(
      40,
      (x, y) => (x < 6 || y < 6 || x > 33 || y > 33) && !(y > 15 && y < 20 && x < 6),
    );
    expect(insideOfFrame(alpha, 40, 40)).toBeNull();
  });
  it("closes a narrow gap, such as between two wing tips, and stays inside", () => {
    const alpha = frame(
      40,
      (x, y) => (x < 6 || y < 6 || x > 33 || y > 33) && !(y < 6 && x >= 19 && x <= 21),
    );
    const inside = insideOfFrameClosingGaps(alpha, 40, 40)!;
    expect(inside).not.toBeNull();
    expect(inside[20 * 40 + 20]).toBe(1);
    expect(inside[0 * 40 + 20]).toBe(0); // outside, beyond the gap
    expect(inside[20 * 40 + 1]).toBe(0); // the frame itself
  });
  it("still gives up on a wide opening", () => {
    const alpha = frame(
      40,
      (x, y) => (x < 6 || y < 6 || x > 33 || y > 33) && !(y < 6 && x > 12 && x < 28),
    );
    expect(insideOfFrameClosingGaps(alpha, 40, 40)).toBeNull();
  });
  it("never shows the picture in the gap or past a thin frame", () => {
    // A 3 px thick frame with a 3 px gap at the top, 10 px in from the edge.
    const ring = (x: number, y: number) =>
      x >= 10 && x <= 29 && y >= 10 && y <= 29 && (x < 13 || y < 13 || x > 26 || y > 26);
    const alpha = frame(40, (x, y) => ring(x, y) && !(y < 13 && x >= 19 && x <= 21));
    const inside = insideOfFrameClosingGaps(alpha, 40, 40)!;
    expect(inside).not.toBeNull();
    expect(inside[20 * 40 + 20]).toBe(1);
    expect(inside[20 * 40 + 13]).toBe(1); // reaches the inner edge
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 40; x++) {
        const outer = x < 10 || x > 29 || y < 10 || y > 29;
        if (outer) expect(inside[y * 40 + x], `${x},${y}`).toBe(0);
      }
    expect(inside[10 * 40 + 20]).toBe(0); // the gap's outer end
  });
});
