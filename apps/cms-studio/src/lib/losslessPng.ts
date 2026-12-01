/**
 * PNG uploads are converted to WebP only when it is truly lossless (owner decision 2026-12-01: never lose quality).
 * The converted file is used only if every pixel decodes identically AND it is smaller; otherwise the original
 * PNG is uploaded untouched. PNGs a browser canvas can't round-trip exactly are never converted:
 * transparency (canvas premultiplies alpha), colour profiles or gamma (canvas would re-map colours), 16-bit depth.
 */

export type PngInfo = { width: number; height: number; bitDepth: number; colorType: number; transparency: boolean; colorManaged: boolean };

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Reads the PNG header chunks. Null when the bytes aren't a well-formed PNG. */
export function pngInfo(bytes: Uint8Array): PngInfo | null {
  if (bytes.length < 33 || PNG_SIG.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let info: PngInfo | null = null;
  while (offset + 8 <= bytes.length) {
    const len = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (offset + 12 + len > bytes.length) return null;
    if (type === "IHDR") {
      const colorType = bytes[offset + 17];
      info = { width: view.getUint32(offset + 8), height: view.getUint32(offset + 12), bitDepth: bytes[offset + 16], colorType, transparency: colorType === 4 || colorType === 6, colorManaged: false };
    } else if (!info) {
      return null;
    } else if (type === "tRNS") {
      info.transparency = true;
    } else if (type === "iCCP" || type === "gAMA" || type === "cHRM") {
      info.colorManaged = true;
    } else if (type === "IDAT" || type === "IEND") {
      break;
    }
    offset += 12 + len;
  }
  return info;
}

/** Whether a canvas can re-encode this PNG with exactly the same pixels. */
export function canConvertLosslessly(info: PngInfo | null): boolean {
  return !!info && info.bitDepth <= 8 && !info.transparency && !info.colorManaged && info.width > 0 && info.height > 0;
}

/** Pick the file to upload: a verified smaller lossless WebP, else the original file unchanged. */
export function chooseUpload<T extends { size: number }>(original: T, converted: T | null, pixelsIdentical: boolean): T {
  return converted && pixelsIdentical && converted.size < original.size ? converted : original;
}

async function pixels(blob: Blob): Promise<Uint8ClampedArray | null> {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

/** Browser only. Returns a smaller, pixel-identical WebP for a PNG when possible; otherwise the same file. */
export async function losslessWebpIfSmaller(file: File): Promise<File> {
  try {
    if (file.type !== "image/png" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return file;
    if (!canConvertLosslessly(pngInfo(new Uint8Array(await file.arrayBuffer())))) return file;
    const bitmap = await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 1 });
    if (blob.type !== "image/webp") return file;
    const after = await pixels(blob);
    const identical = !!after && after.length === before.length && after.every((v, i) => v === before[i]);
    const webp = new File([blob], file.name.replace(/\.png$/i, "") + ".webp", { type: "image/webp", lastModified: file.lastModified });
    return chooseUpload(file, webp, identical);
  } catch {
    return file;
  }
}
