// Owner request 2026-12-02: a vertical's intro paragraph is CMS-managed (Sections → About, about.json), never
// hardcoded. The Club can use it too; on the main site it fills the built-in About letter instead of a new page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SECTION_TYPES, sectionPath, parseSectionPath, validateJsonSection } from "../../packages/content-schema/src/sections.mjs";
import { homePages } from "../../packages/scrapbook-ui/src/home-pages.ts";

const root = path.resolve(import.meta.dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("about_is_a_single_file_section_for_verticals_and_the_club", () => {
  assert.equal(SECTION_TYPES.about.kind, "json");
  assert.deepEqual([...SECTION_TYPES.about.scopes].sort(), ["club", "vertical"]);
  assert.equal(sectionPath("competitive-programming", "about"), "content/verticals/competitive-programming/about.json");
  assert.equal(sectionPath("club", "about"), "content/club/about.json");
  assert.equal(parseSectionPath("content/verticals/ai-ml/about.json")?.type, "about");
});

test("about_accepts_plain_text_and_refuses_html_empty_long_or_unknown_fields", () => {
  const ok = (j) => validateJsonSection("about", j).ok;
  assert.ok(ok({ version: 1, intro: "We solve problems.\n\nEvery week." }));
  assert.ok(ok({ version: 1, heading: "Think sharper", intro: "Hi." }));
  assert.ok(ok({ version: 1, tagline: "Think sharper.\nSolve smarter." }), "tagline only");
  assert.ok(!ok({ version: 1 }), "neither tagline nor intro");
  assert.ok(!ok({ version: 1, intro: "" }), "empty intro");
  assert.ok(!ok({ version: 1, tagline: "a\nb\nc\nd\ne" }), "tagline over 4 lines");
  assert.ok(!ok({ version: 1, tagline: "t".repeat(121) }), "tagline too long");
  assert.ok(!ok({ version: 1, tagline: "<b>x</b>" }), "tagline html");
  assert.ok(!ok({ version: 1, intro: "<script>x</script>" }), "html");
  assert.ok(!ok({ version: 1, intro: "a".repeat(1501) }), "too long");
  assert.ok(!ok({ version: 1, heading: "h".repeat(81), intro: "x" }), "heading too long");
  assert.ok(!ok({ version: 1, intro: "x", extra: 1 }), "unknown field");
});

test("portals_and_the_club_render_about_from_content_with_an_empty_state", () => {
  const view = read("packages/scrapbook-ui/src/components/AboutSection.tsx");
  assert.match(view, /about\?\.intro/);
  assert.match(view, /hasn&apos;t been written yet/);
  assert.match(read("packages/scrapbook-ui/src/components/VerticalPortalHome.tsx"), /about:\(\)=><AboutSection/);
  assert.match(read("packages/scrapbook-ui/src/components/ClubSection.tsx"), /about:\(\)=><AboutSection/);
  assert.match(read("apps/cms-studio/src/app/admin/sections/page.tsx"), /type === "about" \?[\s\S]*<AboutEditor/);
});

test("the_club_about_fills_the_main_site_letter_and_never_adds_a_second_about", () => {
  const ids = homePages({ clubSections: ["about", "events"] }).map(([id]) => id);
  assert.equal(ids.filter((id) => id === "about").length, 1);
  assert.match(read("apps/main-portal/src/components/ScrollHome.tsx"), /<AboutLetter about=\{clubSections\.includes\('about'\)\?club\.about:null\}\/>/);
});
