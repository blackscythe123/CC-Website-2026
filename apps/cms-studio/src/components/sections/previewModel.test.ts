import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { aboutPreview, menuPreview, PREVIEW_MESSAGE, readPreviewMessage } from "./previewModel";

// Owner request 2026-12-03: the Studio shows how a section edit looks on the site, drawn by the sites' own components.
describe("section preview", () => {
  it("the_menu_preview_names_and_orders_sections_like_the_site", () => {
    const m = menuPreview("full-stack", [{ type: "events", title: "Meetups" }, { type: "projects" }]);
    expect(m).toEqual({ kind: "menu", scope: "full-stack", items: ["blogs", "meetups", "projects"] });
    expect(menuPreview("ai-ml", [{ type: "blogs" }])).toMatchObject({ items: ["blogs", "updates"] });
    expect(menuPreview("club", [{ type: "events" }, { type: "people" }])).toMatchObject({ items: ["home", "about", "verticals", "projects", "events", "blogs", "people", "join us"] });
  });
  it("the_about_preview_says_whether_the_about_block_is_shown", () => {
    const about = { version: 1 as const, tagline: "Build things" };
    expect(aboutPreview("full-stack", about, [{ type: "about", title: "Who we are" }])).toMatchObject({ aboutOn: true, title: "Who we are" });
    expect(aboutPreview("full-stack", about, [{ type: "events" }])).toMatchObject({ aboutOn: false });
  });
  it("the_preview_frame_only_takes_messages_from_the_studio_itself", () => {
    const model = menuPreview("club", []);
    expect(readPreviewMessage({ origin: "https://studio.example", data: { type: PREVIEW_MESSAGE, model } }, "https://studio.example")).toEqual(model);
    expect(readPreviewMessage({ origin: "https://evil.example", data: { type: PREVIEW_MESSAGE, model } }, "https://studio.example")).toBeNull();
    expect(readPreviewMessage({ origin: "https://studio.example", data: { type: "other", model } }, "https://studio.example")).toBeNull();
  });
  it("the_preview_uses_the_sites_own_components_not_copies", () => {
    const frame = fs.readFileSync("src/app/preview/section/PreviewFrame.tsx", "utf8");
    expect(frame).toMatch(/from "@coding-club\/scrapbook-ui\/AboutSection"/);
    expect(frame).toMatch(/from "@coding-club\/scrapbook-ui\/VerticalArrival"/);
    expect(fs.readFileSync("src/components/sections/AboutEditor.tsx", "utf8")).toMatch(/<SectionPreview/);
    expect(fs.readFileSync("src/components/sections/ManagePanels.tsx", "utf8")).toMatch(/<SectionPreview/);
  });
});
