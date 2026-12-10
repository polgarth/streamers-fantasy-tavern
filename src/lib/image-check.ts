// Reads an uploaded image's real format and size from its bytes, so a file can't
// pretend to be an image by its name or declared type.

export type ImageFormat = "png" | "jpeg" | "webp";
export type ImageInfo = { format: ImageFormat; width: number; height: number };

export const imageMimeTypes: Record<ImageFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // PNG: signature, then the IHDR chunk with width and height.
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    ascii(bytes, 1, 3) === "PNG" &&
    ascii(bytes, 12, 4) === "IHDR"
  ) {
    return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG: walk the segments to the first start-of-frame marker.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1]!;
      if (marker === 0xff) {
        offset += 1;
        continue;
      }
      const length = view.getUint16(offset + 2);
      const isFrame =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrame)
        return {
          format: "jpeg",
          height: view.getUint16(offset + 5),
          width: view.getUint16(offset + 7),
        };
      if (length < 2) return null;
      offset += 2 + length;
    }
    return null;
  }
  // WebP: RIFF container with a VP8, VP8L or VP8X chunk.
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return {
        format: "webp",
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      const read24 = (at: number) => bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
      return { format: "webp", width: read24(24) + 1, height: read24(27) + 1 };
    }
  }
  return null;
}

export const tagLogoRules = { maxBytes: 256 * 1024, minSide: 32, maxSide: 512 };

/** Why a tag logo can't be used, or null if it's fine. */
export function tagLogoProblem(bytes: Uint8Array): string | null {
  if (bytes.length > tagLogoRules.maxBytes) return "The logo must be 256 KB or smaller.";
  const info = readImageInfo(bytes);
  if (!info) return "The logo must be a PNG, JPG or WebP image.";
  const { width, height } = info;
  if (width < tagLogoRules.minSide || height < tagLogoRules.minSide)
    return `The logo must be at least ${tagLogoRules.minSide}×${tagLogoRules.minSide} pixels.`;
  if (width > tagLogoRules.maxSide || height > tagLogoRules.maxSide)
    return `The logo can be at most ${tagLogoRules.maxSide}×${tagLogoRules.maxSide} pixels.`;
  return null;
}
