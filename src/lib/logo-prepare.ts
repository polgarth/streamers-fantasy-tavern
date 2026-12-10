// Browser side: turns any picture the member picks (often a large phone photo)
// into a logo that meets the server's rules, by scaling it down to at most
// 512×512 and re-encoding it. The server still checks the result.
import { tagLogoRules } from "@/lib/image-check";

async function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Returns the logo bytes as base64, or throws an Error with a message for the member. */
export async function prepareTagLogo(file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This file couldn't be opened as an image. Use a PNG, JPG or WebP picture.");
  }
  const { width, height } = bitmap;
  if (width < tagLogoRules.minSide || height < tagLogoRules.minSide) {
    bitmap.close();
    throw new Error(
      `The logo must be at least ${tagLogoRules.minSide}×${tagLogoRules.minSide} pixels.`,
    );
  }

  const fitsAsIs =
    width <= tagLogoRules.maxSide &&
    height <= tagLogoRules.maxSide &&
    file.size <= tagLogoRules.maxBytes &&
    /^image\/(png|jpeg|webp)$/.test(file.type);
  let blob: Blob | null = fitsAsIs ? file : null;
  if (!blob) {
    const scale = Math.min(1, tagLogoRules.maxSide / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(tagLogoRules.minSide, Math.round(width * scale));
    canvas.height = Math.max(tagLogoRules.minSide, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // WebP keeps transparency and stays small; older Safari falls back to PNG, then JPEG.
    for (const [type, quality] of [
      ["image/webp", 0.9],
      ["image/webp", 0.75],
      ["image/png", undefined],
      ["image/jpeg", 0.85],
    ] as const) {
      const candidate = await toBlob(canvas, type, quality);
      if (candidate && candidate.type === type && candidate.size <= tagLogoRules.maxBytes) {
        blob = candidate;
        break;
      }
    }
  }
  bitmap.close();
  if (!blob) throw new Error("This picture is too detailed to fit in 256 KB. Try a simpler logo.");

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}
