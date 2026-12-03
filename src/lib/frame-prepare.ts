// Browser side, admin panel: checks a frame picture, scales it to at most
// 512×512 WebP and measures its transparent middle. The server checks again.
import { measureFrameHole } from "@/lib/frames";

const maxSide = 512;
const maxBytes = 1024 * 1024;

async function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareFramePicture(file: File): Promise<{ base64: string; hole: number; preview: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This file couldn't be opened as an image. Use a PNG or WebP picture.");
  }
  const { width, height } = bitmap;
  if (Math.abs(width - height) > 2) { bitmap.close(); throw new Error("A frame picture must be square."); }
  if (width < 256) { bitmap.close(); throw new Error("A frame picture must be at least 256×256 pixels."); }

  const side = Math.min(maxSide, width);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, side, side);
  bitmap.close();

  const pixels = context.getImageData(0, 0, side, side).data;
  const alpha = (x: number, y: number) => pixels[(y * side + x) * 4 + 3] ?? 255;
  if (alpha(side >> 1, side >> 1) > 40) throw new Error("The middle of the frame must be transparent. Cut it out and save as PNG or WebP.");
  const hole = measureFrameHole(alpha, side, side);
  if (hole < 0.2) throw new Error("The transparent middle is too small for an avatar.");

  let blob: Blob | null = null;
  for (const [type, quality] of [["image/webp", 0.88], ["image/webp", 0.75], ["image/png", undefined]] as const) {
    const candidate = await toBlob(canvas, type, quality);
    if (candidate && candidate.type === type && candidate.size <= maxBytes) { blob = candidate; break; }
  }
  if (!blob) throw new Error("This picture is too large even after compressing. Try a simpler version.");

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return { base64: btoa(binary), hole: Math.min(0.5, hole), preview: URL.createObjectURL(blob) };
}
