// Browser side: the line around a frame that lightning crawls along. From the
// centre outwards, each ray finds where the frame starts (its inner edge) and
// where it ends; the line runs a little way into the frame from the inner edge
// (half its thickness, but not out to far-reaching ornaments such as wing tips).
// The result follows the frame's own shape: round, square or anything else.

import { loadFrameAlpha } from "@/lib/frame-mask";

const seeThrough = 128;
/** How far into the frame the line may go, at most (share of the picture's size). */
const maxDepth = 0.05;

/** Points around the frame, clockwise from the right, in shares of the picture (0–1). */
export type FrameRing = { x: number; y: number }[];

const cache = new Map<string, Promise<FrameRing | null>>();

export function frameRing(url: string): Promise<FrameRing | null> {
  let ring = cache.get(url);
  if (!ring) {
    ring = loadFrameAlpha(url)
      .then((loaded) => (loaded ? ringOfFrame(loaded.alpha, loaded.size, loaded.size) : null))
      .catch(() => null);
    cache.set(url, ring);
  }
  return ring;
}

/** The same rule on raw alpha values; exported for tests. */
export function ringOfFrame(
  alpha: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  steps = 96,
): FrameRing | null {
  const cx = width / 2;
  const cy = height / 2;
  const reach = Math.hypot(cx, cy);
  const opaque = (x: number, y: number) => {
    const px = Math.round(x),
      py = Math.round(y);
    if (px < 0 || py < 0 || px >= width || py >= height) return false;
    return (alpha[py * width + px] ?? 0) >= seeThrough;
  };
  const radii: (number | null)[] = [];
  for (let step = 0; step < steps; step++) {
    const angle = (step / steps) * Math.PI * 2;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    let inner: number | null = null;
    let outer: number | null = null;
    for (let r = 1; r < reach; r += 0.5) {
      const hit = opaque(cx + dx * r, cy + dy * r);
      if (hit && inner === null) inner = r;
      if (!hit && inner !== null) {
        outer = r;
        break;
      }
    }
    if (inner === null) {
      radii.push(null);
      continue;
    }
    const thickness = (outer ?? inner) - inner;
    radii.push(inner + Math.min(thickness / 2, maxDepth * width));
  }
  const known = radii.filter((r): r is number => r !== null);
  if (known.length < steps / 2) return null;
  // Rays that missed the frame (a gap) borrow from their nearest neighbours.
  const filled = radii.map((r, index) => {
    if (r !== null) return r;
    for (let offset = 1; offset < steps; offset++) {
      const before = radii[(index - offset + steps) % steps];
      const after = radii[(index + offset) % steps];
      if (before != null && after != null) return (before + after) / 2;
      if (before != null) return before;
      if (after != null) return after;
    }
    return known[0]!;
  });
  // Smooth out single-ray spikes (thin ornaments, holes in the art).
  const smooth = filled.map((_, index) => {
    const window = [-2, -1, 0, 1, 2]
      .map((offset) => filled[(index + offset + steps) % steps]!)
      .sort((a, b) => a - b);
    return window[2]!;
  });
  return smooth.map((r, step) => {
    const angle = (step / steps) * Math.PI * 2;
    return { x: (cx + Math.cos(angle) * r) / width, y: (cy + Math.sin(angle) * r) / height };
  });
}
