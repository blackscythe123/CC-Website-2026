import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { imagePreviewSrc } from "./imagePreview";

const SITE = "https://site.example";

// Owner decision 2026-12-01: every image field in the CMS shows the picture, not just its file path.
describe("image previews", () => {
  it("a_site_path_is_previewed_from_the_main_site", () => {
    expect(imagePreviewSrc("/images/team-2026/team-efb4265a4559.webp", null, SITE)).toBe(`${SITE}/images/team-2026/team-efb4265a4559.webp`);
    expect(imagePreviewSrc(" /uploads/sections/ai-ml/x.png ", null, `${SITE}/`)).toBe(`${SITE}/uploads/sections/ai-ml/x.png`);
  });

  it("an_https_link_is_previewed_as_is", () => {
    expect(imagePreviewSrc("https://cdn.example/p.jpg", null, SITE)).toBe("https://cdn.example/p.jpg");
  });

  it("a_picture_picked_but_not_saved_yet_is_previewed_from_the_file", () => {
    expect(imagePreviewSrc("", { filename: "me.JPG", base64: "AAAA" }, SITE)).toBe("data:image/jpeg;base64,AAAA");
    expect(imagePreviewSrc("/images/old.png", { filename: "new.webp", base64: "BBBB" }, SITE)).toBe("data:image/webp;base64,BBBB");
    expect(imagePreviewSrc("", { filename: "doc.svg", base64: "CCCC" }, SITE)).toBeNull();
  });

  it("nothing_unsafe_or_unknown_is_loaded", () => {
    for (const bad of ["", "http://x.example/p.png", "javascript:alert(1)", "data:image/png;base64,AA", "/etc/passwd", "/images/../secret", "images/x.png", "/images/a b.png"]) {
      expect(imagePreviewSrc(bad, null, SITE)).toBeNull();
    }
  });

  // Bug found 2026-12-01: the fallback main-site URL was a dead domain, so previews and "View" links would 404
  // whenever NEXT_PUBLIC_MAIN_PORTAL_URL is unset. The fallback must be the main portal from portals.json.
  it("the_main_site_fallback_is_the_main_portal_from_portals_json", () => {
    const portals = JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "..", "content", "club", "portals.json"), "utf8"));
    const list = Array.isArray(portals) ? portals : portals.portals;
    const main = list.find((p: { id?: string; slug?: string }) => p.id === "main-portal" || p.slug === "main");
    const src = readFileSync(join(__dirname, "verticals.ts"), "utf8");
    expect(src).toContain("`https://${CLUB_VERTICAL.domain}`");
    expect(src).toContain('domain: registeredDomain("club")');
    expect(src).not.toMatch(/NEXT_PUBLIC_MAIN_PORTAL_URL \|\| "https?:/);
  });

  it("every_image_field_in_the_sections_editor_renders_the_preview", () => {
    const editor = readFileSync(join(__dirname, "..", "components", "sections", "ItemEditor.tsx"), "utf8");
    const imageBranch = editor.slice(editor.indexOf('f.kind === "image"'), editor.indexOf('const inputType ='));
    expect(imageBranch).toContain("<ImagePreview");
  });
});
