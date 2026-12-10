import { describe, expect, it } from "vitest";
import { ringOfFrame } from "@/lib/frame-ring";

function frame(size: number, draw: (x: number, y: number) => boolean) {
  const alpha = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) alpha[y * size + x] = draw(x, y) ? 255 : 0;
  return alpha;
}

describe("line around a frame for lightning", () => {
  it("runs inside a square frame's band, all the way round", () => {
    // A 10 px thick square frame from 20 to 140 on a 160 px picture.
    const alpha = frame(
      160,
      (x, y) =>
        x >= 20 && x < 140 && y >= 20 && y < 140 && (x < 30 || y < 30 || x >= 130 || y >= 130),
    );
    const ring = ringOfFrame(alpha, 160, 160, 64)!;
    expect(ring).toHaveLength(64);
    for (const point of ring) {
      const x = point.x * 160,
        y = point.y * 160;
      const inBand =
        (x >= 19 && x <= 31) ||
        (x >= 129 && x <= 141) ||
        (y >= 19 && y <= 31) ||
        (y >= 129 && y <= 141);
      expect(inBand, `${x.toFixed(1)},${y.toFixed(1)}`).toBe(true);
    }
  });
  it("doesn't follow long ornaments out of the frame", () => {
    // A round frame with a long spike to the right.
    const alpha = frame(160, (x, y) => {
      const r = Math.hypot(x - 80, y - 80);
      return (r >= 50 && r <= 58) || (y >= 79 && y <= 81 && x >= 130);
    });
    const ring = ringOfFrame(alpha, 160, 160, 64)!;
    const right = ring[0]!;
    expect(right.x * 160).toBeLessThan(140);
    expect(right.x * 160).toBeGreaterThan(128);
  });
  it("bridges a small gap and gives up on a picture with no frame", () => {
    const gap = frame(160, (x, y) => {
      const r = Math.hypot(x - 80, y - 80);
      return r >= 50 && r <= 58 && !(x > 125 && Math.abs(y - 80) < 4);
    });
    expect(ringOfFrame(gap, 160, 160, 64)).not.toBeNull();
    expect(ringOfFrame(new Uint8Array(160 * 160), 160, 160, 64)).toBeNull();
  });
});
