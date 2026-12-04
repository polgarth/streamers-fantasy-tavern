// Browser side: the shape of the inside of a frame, so the avatar can fill it
// completely (round, square or any other shape). The frame picture is scanned
// once per address: everything reachable from the centre through see-through
// pixels is "inside", grown a little so the picture tucks under the frame's
// inner edge. Narrow gaps in the frame (for example between two wing tips) are
// closed first, up to a few pixels wide. Returns a mask image (data URL), or
// null when the inside can't be found (it would leak out through a wider
// opening); the avatar is then shown as a circle.

const size = 160;
const seeThrough = 128;
const tuckUnder = 2;
// Gaps up to about twice this many pixels (at 160 px) are treated as closed.
const maxClose = 3;

const cache = new Map<string, Promise<string | null>>();

export function frameMask(url: string): Promise<string | null> {
  let mask = cache.get(url);
  if (!mask) {
    mask = build(url).catch(() => null);
    cache.set(url, mask);
  }
  return mask;
}

/** The same rule on raw alpha values; exported for tests. */
export function insideOfFrame(alpha: Uint8ClampedArray | Uint8Array, width: number, height: number, grow = tuckUnder): Uint8Array | null {
  const inside = new Uint8Array(width * height);
  const start = (height >> 1) * width + (width >> 1);
  if ((alpha[start] ?? 255) >= seeThrough) return null;
  const stack = [start];
  inside[start] = 1;
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % width, y = (index - x) / width;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return null;
    for (const next of [index - 1, index + 1, index - width, index + width]) {
      if (!inside[next] && (alpha[next] ?? 255) < seeThrough) { inside[next] = 1; stack.push(next); }
    }
  }
  let grown = inside;
  for (let step = 0; step < grow; step++) {
    const next = grown.slice();
    for (let index = 0; index < grown.length; index++) {
      if (grown[index]) continue;
      const x = index % width;
      if ((x > 0 && grown[index - 1]) || (x < width - 1 && grown[index + 1]) || grown[index - width] || grown[index + width]) next[index] = 1;
    }
    grown = next;
  }
  return grown;
}

/**
 * Like insideOfFrame, but first closes narrow gaps: the frame is thickened by
 * 1, 2… maxClose pixels until the inside no longer leaks, and the inside is
 * then grown back by the same amount so it still reaches the frame's edge.
 */
export function insideOfFrameClosingGaps(alpha: Uint8ClampedArray | Uint8Array, width: number, height: number, grow = tuckUnder): Uint8Array | null {
  let thick: Uint8Array = Uint8Array.from(alpha, (value) => (value >= seeThrough ? 255 : 0));
  for (let close = 0; close <= maxClose; close++) {
    if (close > 0) thick = thicken(thick, width);
    const inside = insideOfFrame(thick, width, height, grow + close);
    if (inside) {
      // Growing back must not cover the frame itself where it was thickened.
      if (close > 0) for (let index = 0; index < inside.length; index++) if ((alpha[index] ?? 255) >= 250 && !nearSeeThrough(alpha, index, width, grow)) inside[index] = 0;
      return inside;
    }
  }
  return null;
}

function thicken(opaque: Uint8Array, width: number) {
  const next = opaque.slice();
  for (let index = 0; index < opaque.length; index++) {
    if (opaque[index]) continue;
    const x = index % width;
    if ((x > 0 && opaque[index - 1]) || (x < width - 1 && opaque[index + 1]) || opaque[index - width] || opaque[index + width]) next[index] = 255;
  }
  return next;
}

/** Whether a see-through pixel lies within reach pixels (the tuck under the frame's edge). */
function nearSeeThrough(alpha: Uint8ClampedArray | Uint8Array, index: number, width: number, reach: number) {
  const x0 = index % width, y0 = (index - x0) / width;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (Math.abs(dx) + Math.abs(dy) > reach) continue;
    const x = x0 + dx, y = y0 + dy;
    if (x < 0 || x >= width || y < 0) continue;
    const value = alpha[y * width + x];
    if (value !== undefined && value < seeThrough) return true;
  }
  return false;
}

async function build(url: string): Promise<string | null> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size);
  const alpha = new Uint8ClampedArray(size * size);
  for (let index = 0; index < alpha.length; index++) alpha[index] = pixels.data[index * 4 + 3] ?? 255;
  const inside = insideOfFrameClosingGaps(alpha, size, size);
  if (!inside) return null;
  for (let index = 0; index < inside.length; index++) {
    pixels.data[index * 4] = 255;
    pixels.data[index * 4 + 1] = 255;
    pixels.data[index * 4 + 2] = 255;
    pixels.data[index * 4 + 3] = inside[index] ? 255 : 0;
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/png");
}
