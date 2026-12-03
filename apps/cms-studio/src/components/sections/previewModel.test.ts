import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";
import { aboutPreview, draftForPreview, menuPreview, PREVIEW_MESSAGE, readPreviewMessage, sectionPreview } from "./previewModel";
import { emptyForm } from "./sectionForms";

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

// Owner rule 2026-12-03: "if they editing any content in section you should clearly show a preview".
describe("every section edit has a live preview", () => {
  const today = "2026-12-03";
  it("every_section_type_the_studio_edits_has_a_preview", () => {
    for (const type of Object.keys(SECTION_TYPES) as SectionType[]) {
      const m = SECTION_TYPES[type].kind === "items"
        ? sectionPreview({ scope: type === "people" ? "club" : "full-stack", type, draft: draftForPreview(type, emptyForm(type), "", today) })
        : sectionPreview({ scope: "full-stack", type, json: null });
      expect(m.kind, type).toBe("section");
    }
    const editors = ["ItemEditor", "LeaderboardEditor", "RoadmapEditor", "QuestionsEditor", "AboutEditor"];
    for (const e of editors) expect(fs.readFileSync(`src/components/sections/${e}.tsx`, "utf8"), e).toMatch(/<SectionPreview/);
  });
  it("a_new_item_shows_from_the_first_keystroke_with_stand_ins_for_what_is_missing", () => {
    const form = emptyForm("events");
    form.values.title = "Git workshop";
    const draft = draftForPreview("events", form, "git-workshop", today);
    expect(draft.missing).toEqual(["Date", "Venue", "Short summary"]);
    const m = sectionPreview({ scope: "full-stack", type: "events", sections: [{ type: "events" }], draft });
    if (m.kind !== "section") throw new Error("not a section");
    expect(m.data.events.map((e) => e.title)).toEqual(["Git workshop"]);
    expect(m.notes.join(" ")).toMatch(/Still to fill in: Date, Venue, Short summary/);
  });
  it("an_edited_item_replaces_its_published_copy_and_keeps_the_site_order", () => {
    const item = (slug: string, title: string, date: string) => ({ slug, body: "", frontmatter: { title, date, venue: "Lab", kind: "talk", summary: "s" } });
    const form = emptyForm("events");
    Object.assign(form.values, { title: "Renamed", date: "2026-01-01", venue: "Lab", kind: "talk", summary: "s" });
    const m = sectionPreview({
      scope: "full-stack",
      type: "events",
      sections: [{ type: "events" }],
      items: [item("b", "Later", "2026-05-01"), item("a", "Old title", "2026-03-01")],
      draft: draftForPreview("events", form, "a", today),
    });
    if (m.kind !== "section") throw new Error("not a section");
    expect(m.data.events.map((e) => e.title)).toEqual(["Renamed", "Later"]);
  });
  it("the_preview_says_when_the_site_will_not_show_the_edit", () => {
    const form = emptyForm("hall-of-fame");
    Object.assign(form.values, { result: "1st", event: "Hack", year: "2026", summary: "s" });
    form.people = [{ name: "Asha", photo: "" }];
    const m = sectionPreview({ scope: "full-stack", type: "hall-of-fame", sections: [{ type: "events" }], draft: draftForPreview("hall-of-fame", form, "win", today) });
    expect(m.kind === "section" && m.notes.join(" ")).toMatch(/switched off[\s\S]*not featured/);
  });
  it("a_picture_picked_from_the_computer_shows_in_the_preview", () => {
    const form = emptyForm("events");
    Object.assign(form.values, { title: "T", date: "2026-01-01", venue: "Lab", kind: "talk", summary: "s" });
    const pic = "data:image/png;base64,AAAA";
    const m = sectionPreview({ scope: "full-stack", type: "events", draft: { ...draftForPreview("events", form, "t", today), pictures: { poster: pic } } });
    expect(m.kind === "section" && m.data.events[0].poster).toBe(pic);
  });
  it("a_leaderboard_or_roadmap_that_does_not_pass_the_checks_says_why", () => {
    const m = sectionPreview({ scope: "competitive-programming", type: "leaderboard", sections: [{ type: "leaderboard" }], json: { version: 1, boards: "x" } });
    expect(m.kind === "section" && m.notes[0]).toMatch(/can't be shown yet/);
  });
  it("the_preview_frame_draws_club_sections_with_the_main_sites_own_layouts", () => {
    const frame = fs.readFileSync("src/app/preview/section/PreviewFrame.tsx", "utf8");
    for (const c of ["VerticalPortalHome", "ClubSection", "EventsBooks", "ProjectsIsolated", "RoadmapLab", "AboutLetter", "People"]) expect(frame, c).toMatch(new RegExp(`from "@coding-club/scrapbook-ui/${c}"`));
  });
});
