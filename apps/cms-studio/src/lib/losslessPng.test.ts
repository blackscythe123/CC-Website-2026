import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canConvertLosslessly, chooseUpload, pngInfo } from "./losslessPng";

// Owner decision 2026-12-01: a PNG upload becomes WebP only if it is lossless (pixel-identical) and smaller.
function png(chunks: [string, number[]][], colorType = 2, bitDepth = 8): Uint8Array {
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const chunk = (type: string, data: number[]) => [...u32(data.length), ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  const ihdr = [...u32(640), ...u32(480), bitDepth, colorType, 0, 0, 0];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk("IHDR", ihdr), ...chunks.flatMap(([t, d]) => chunk(t, d)), ...chunk("IDAT", [1, 2]), ...chunk("IEND", [])]);
}

describe("lossless PNG to WebP", () => {
  it("only_plain_opaque_8_bit_pngs_are_converted", () => {
    expect(pngInfo(png([]))).toMatchObject({ width: 640, height: 480, transparency: false, colorManaged: false });
    expect(canConvertLosslessly(pngInfo(png([])))).toBe(true);
    expect(canConvertLosslessly(pngInfo(png([["sRGB", [0]]])))).toBe(true);
    expect(canConvertLosslessly(pngInfo(png([], 6)))).toBe(false); // RGBA
    expect(canConvertLosslessly(pngInfo(png([["tRNS", [0, 0]]])))).toBe(false); // transparent colour
    expect(canConvertLosslessly(pngInfo(png([["iCCP", [1, 0, 0]]])))).toBe(false); // colour profile
    expect(canConvertLosslessly(pngInfo(png([["gAMA", [0, 0, 177, 143]]])))).toBe(false);
    expect(canConvertLosslessly(pngInfo(png([], 2, 16)))).toBe(false); // 16-bit
    expect(canConvertLosslessly(pngInfo(new Uint8Array([1, 2, 3])))).toBe(false); // not a PNG
  });

  it("the_webp_is_used_only_when_pixel_identical_and_smaller_otherwise_the_png_is_kept", () => {
    const original = { size: 75_000, name: "a.png" };
    expect(chooseUpload(original, { size: 40_000, name: "a.webp" }, true).name).toBe("a.webp");
    expect(chooseUpload(original, { size: 40_000, name: "a.webp" }, false).name).toBe("a.png");
    expect(chooseUpload(original, { size: 372_000, name: "a.webp" }, true).name).toBe("a.png"); // like Potri's photo
    expect(chooseUpload(original, null, true).name).toBe("a.png");
  });

  it("every_upload_path_runs_pngs_through_the_lossless_check", () => {
    const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
    expect(read("components/sections/ItemEditor.tsx")).toContain("losslessWebpIfSmaller(");
    expect(read("lib/hooks/useArticleDraft.ts")).toContain("losslessWebpIfSmaller(");
  });
});
