// Browser side: the shape of the inside of a frame, so the avatar can fill it
// completely (round, square or any other shape). The frame picture is scanned
// once per address: everything reachable from the centre through see-through
// pixels is "inside", grown a little so the picture tucks under the frame's
// inner edge. Returns a mask image (data URL), or null when the inside can't
// be found (it would leak out through a gap in the frame); the avatar is then
// shown as a circle.

const size = 160;
const seeThrough = 128;
const tuckUnder = 2;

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
  const inside = insideOfFrame(alpha, size, size);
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
