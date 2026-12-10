import { describe, expect, it } from "vitest";
import { readImageInfo, tagLogoProblem } from "@/lib/image-check";

function png(width: number, height: number) {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number) {
  // SOI, an APP0 segment, then SOF0 with the size.
  const bytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0, 0, 0, 0, 0x03,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const view = new DataView(bytes.buffer);
  view.setUint16(13, height);
  view.setUint16(15, width);
  return bytes;
}

function webpLossless(width: number, height: number) {
  const bytes = new Uint8Array(32);
  bytes.set(
    [..."RIFF"].map((c) => c.charCodeAt(0)),
    0,
  );
  bytes.set(
    [..."WEBPVP8L"].map((c) => c.charCodeAt(0)),
    8,
  );
  bytes[20] = 0x2f;
  new DataView(bytes.buffer).setUint32(21, (width - 1) | ((height - 1) << 14), true);
  return bytes;
}

describe("Image check", () => {
  it("reads the real format and size", () => {
    expect(readImageInfo(png(64, 48))).toEqual({ format: "png", width: 64, height: 48 });
    expect(readImageInfo(jpeg(300, 200))).toEqual({ format: "jpeg", width: 300, height: 200 });
    expect(readImageInfo(webpLossless(128, 96))).toEqual({
      format: "webp",
      width: 128,
      height: 96,
    });
  });

  it("rejects files that only claim to be images", () => {
    expect(
      readImageInfo(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")),
    ).toBeNull();
    expect(readImageInfo(new TextEncoder().encode("GIF89a......................"))).toBeNull();
    expect(
      tagLogoProblem(new TextEncoder().encode("<html><script>alert(1)</script></html>")),
    ).toMatch(/PNG, JPG or WebP/);
  });

  it("enforces the tag logo limits", () => {
    expect(tagLogoProblem(png(128, 128))).toBeNull();
    expect(tagLogoProblem(png(16, 16))).toMatch(/at least 32/);
    expect(tagLogoProblem(png(1024, 512))).toMatch(/at most 512/);
    expect(tagLogoProblem(new Uint8Array(300 * 1024))).toMatch(/256 KB/);
  });
});
