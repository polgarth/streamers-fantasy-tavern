import { describe, expect, it } from "vitest";
import { frameGiftLimit, framePath, frameScale, frameUrl, measureFrameHole } from "@/lib/frames";

describe("frame gift limit", () => {
  it("is 20% of followers, at least 3, with the yearly plan", () => {
    expect(frameGiftLimit(0, true)).toBe(3);
    expect(frameGiftLimit(14, true)).toBe(3);
    expect(frameGiftLimit(25, true)).toBe(5);
    expect(frameGiftLimit(130, true)).toBe(26);
  });
  it("is 10% of followers, rounded down, at least 1", () => {
    expect(frameGiftLimit(0)).toBe(1);
    expect(frameGiftLimit(9)).toBe(1);
    expect(frameGiftLimit(25)).toBe(2);
    expect(frameGiftLimit(130)).toBe(13);
  });
});

describe("frame pictures", () => {
  const picture = {
    full_path: "/frames/a.webp",
    simple_path: "abc/simple-1.webp",
    spark_color: "#ffffff",
    hole: 0.36,
  };
  it("streamers wear the full version, viewers the simple one", () => {
    expect(framePath({ kind: "own", frame: picture })).toBe("/frames/a.webp");
    expect(framePath({ kind: "gift", frame: picture })).toBe("abc/simple-1.webp");
  });
  it("keeps site paths and previews as they are and builds storage addresses", () => {
    expect(frameUrl("/frames/a.webp")).toBe("/frames/a.webp");
    expect(frameUrl("blob:http://x/1")).toBe("blob:http://x/1");
    expect(frameUrl("abc/simple-1.webp")).toMatch(
      /\/storage\/v1\/object\/public\/avatar-frames\/abc\/simple-1\.webp$|^abc\/simple-1\.webp$/,
    );
  });
  it("sizes the frame so the avatar fills its middle", () => {
    // Avatar diameter 1 → frame width 1/(2·hole), a little smaller so the avatar tucks under the edge.
    expect(frameScale(0.36) * 2 * 0.36).toBeCloseTo(0.96);
  });
  it("measures the transparent middle", () => {
    const size = 400,
      radius = 130;
    const alpha = (x: number, y: number) =>
      Math.hypot(x - size / 2, y - size / 2) < radius ? 0 : 255;
    expect(measureFrameHole(alpha, size, size)).toBeCloseTo(radius / size, 2);
  });
});
