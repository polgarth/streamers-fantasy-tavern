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
export function insideOfFrame(
  alpha: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  grow = tuckUnder,
): Uint8Array | null {
  const inside = new Uint8Array(width * height);
  const start = (height >> 1) * width + (width >> 1);
  if ((alpha[start] ?? 255) >= seeThrough) return null;
  const stack = [start];
  inside[start] = 1;
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % width,
      y = (index - x) / width;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return null;
    for (const next of [index - 1, index + 1, index - width, index + width]) {
      if (!inside[next] && (alpha[next] ?? 255) < seeThrough) {
        inside[next] = 1;
        stack.push(next);
      }
    }
  }
  let grown = inside;
  for (let step = 0; step < grow; step++) {
    const next = grown.slice();
    for (let index = 0; index < grown.length; index++) {
      if (grown[index]) continue;
      const x = index % width;
      if (
        (x > 0 && grown[index - 1]) ||
        (x < width - 1 && grown[index + 1]) ||
        grown[index - width] ||
        grown[index + width]
      )
        next[index] = 1;
    }
    grown = next;
  }
  return grown;
}

/**
 * Like insideOfFrame, but first closes narrow gaps. The frame is thickened by
 * 1, 2… maxClose pixels until the inside no longer leaks. The inside found
 * that way is then widened back to the frame's real inner edge, but only
 * through see-through pixels that can't be reached from outside the frame, so
 * the picture never shows through the gap itself or past the frame. Finally it
 * tucks under the frame's edge as usual.
 */
export function insideOfFrameClosingGaps(
  alpha: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  grow = tuckUnder,
): Uint8Array | null {
  const clear = (index: number) => (alpha[index] ?? 255) < seeThrough;
  let thick: Uint8Array = Uint8Array.from(alpha, (value) => (value >= seeThrough ? 255 : 0));
  for (let close = 0; close <= maxClose; close++) {
    if (close > 0) thick = thicken(thick, width);
    const core = insideOfFrame(thick, width, height, 0);
    if (!core) continue;
    if (close === 0) return insideOfFrame(alpha, width, height, grow);
    // Everything the outside reaches without crossing the thickened frame.
    const outside = new Uint8Array(width * height);
    const stack: number[] = [];
    for (let x = 0; x < width; x++) for (const y of [0, height - 1]) stack.push(y * width + x);
    for (let y = 0; y < height; y++) for (const x of [0, width - 1]) stack.push(y * width + x);
    while (stack.length) {
      const index = stack.pop()!;
      if (outside[index] || thick[index]) continue;
      outside[index] = 1;
      const x = index % width;
      if (x > 0) stack.push(index - 1);
      if (x < width - 1) stack.push(index + 1);
      if (index >= width) stack.push(index - width);
      if (index + width < width * height) stack.push(index + width);
    }
    // Widen the core back over the see-through pixels it lost to thickening.
    let inside = core;
    for (let step = 0; step < close; step++)
      inside = widen(inside, width, (index) => clear(index) && !outside[index]);
    // Tuck under the frame's inner edge: onto the frame itself only.
    for (let step = 0; step < grow; step++) inside = widen(inside, width, (index) => !clear(index));
    return inside;
  }
  return null;
}

function thicken(opaque: Uint8Array, width: number) {
  const next = opaque.slice();
  for (let index = 0; index < opaque.length; index++) {
    if (opaque[index]) continue;
    const x = index % width;
    if (
      (x > 0 && opaque[index - 1]) ||
      (x < width - 1 && opaque[index + 1]) ||
      opaque[index - width] ||
      opaque[index + width]
    )
      next[index] = 255;
  }
  return next;
}

/** One pixel wider in the four directions, only onto pixels `allowed` accepts. */
function widen(inside: Uint8Array, width: number, allowed: (index: number) => boolean) {
  const next = inside.slice();
  for (let index = 0; index < inside.length; index++) {
    if (inside[index] || !allowed(index)) continue;
    const x = index % width;
    if (
      (x > 0 && inside[index - 1]) ||
      (x < width - 1 && inside[index + 1]) ||
      inside[index - width] ||
      inside[index + width]
    )
      next[index] = 1;
  }
  return next;
}

/** A frame picture drawn at `size` × `size`: the canvas, its pixels and their alpha values. */
export async function loadFrameAlpha(url: string) {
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
  for (let index = 0; index < alpha.length; index++)
    alpha[index] = pixels.data[index * 4 + 3] ?? 255;
  return { canvas, context, pixels, alpha, size };
}

async function build(url: string): Promise<string | null> {
  const loaded = await loadFrameAlpha(url);
  if (!loaded) return null;
  const { canvas, context, pixels, alpha } = loaded;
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
