// Owner decision 2026-12-02 (after the AR/VR viewers, PR #79): a vertical may build its own custom features inside its
// own portal app, and those need not be CMS-managed. They must never break the CMS sections: the home page keeps the
// CMS-driven <VerticalPortalHome> first and intact, custom blocks go after it (or on their own routes), and no custom
// element reuses a CMS section anchor id. Rules: CLAUDE.md §4 "A vertical's own custom features", AGENTS.md §11.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SECTION_TYPES, validateCustomSections } from "../../packages/content-schema/src/sections.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const portals = fs.readdirSync(path.join(root, "apps")).filter((a) => /-portal$/.test(a) && a !== "main-portal" || a === "vertical-portal-template");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const filesIn = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? filesIn(`${dir}/${e.name}`) : /\.(tsx?|css)$/.test(e.name) ? [`${dir}/${e.name}`] : []);

test("every_portal_home_renders_the_cms_sections_first_and_intact", () => {
  assert.ok(portals.length >= 9, "all vertical portals and the template are checked");
  for (const app of portals) {
    const page = read(`apps/${app}/src/app/page.tsx`);
    const home = page.match(/<VerticalPortalHome\b[\s\S]*?\/>/)?.[0] ?? "";
    assert.equal(page.match(/<VerticalPortalHome\b/g)?.length, 1, `${app}: exactly one <VerticalPortalHome>`);
    assert.match(home, /\bsections=\{getSections\(\)\}/, `${app}: sections={getSections()} passed unfiltered`);
    assert.match(home, /\bblogs=\{postsToBlogs\(/, `${app}: blogs come from the portal's posts`);
    // Custom blocks may follow the CMS home, never come before it or wrap it.
    assert.match(page, /(return|=>)\s*\(?\s*(<>\s*)?<VerticalPortalHome\b/, `${app}: <VerticalPortalHome> is the first thing on the page`);
    const loader = read(`apps/${app}/src/lib/sections.ts`);
    assert.match(loader, /return loadPortalSections\(resolveContentDir\(\), portalConfig\.verticalSlug\);/, `${app}: getSections reads the CMS sections unchanged`);
  }
});

test("no_custom_element_reuses_a_cms_section_anchor", () => {
  const reserved = [...Object.keys(SECTION_TYPES), "blogs", "dispatches"];
  const anchor = new RegExp(`section-(?:${reserved.join("|")})(?![a-z0-9-])`);
  for (const app of portals) {
    for (const file of filesIn(`apps/${app}/src`)) {
      assert.doesNotMatch(read(file), anchor, `${file} uses a CMS section id; give custom blocks their own id (e.g. section-ar-viewer)`);
    }
  }
});

test("a_portals_declared_blocks_and_its_code_match_exactly", () => {
  for (const app of portals) {
    const manifestFile = path.join(root, "apps", app, "custom-sections.json");
    const page = read(`apps/${app}/src/app/page.tsx`);
    const layout = read(`apps/${app}/src/app/layout.tsx`);
    if (!fs.existsSync(manifestFile)) {
      assert.doesNotMatch(page, /\bcustom=\{/, `${app}: passes custom blocks without declaring them in custom-sections.json`);
      continue;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    const r = validateCustomSections(manifest);
    assert.ok(r.ok, `${app}/custom-sections.json: ${r.errors.join("; ")}`);
    assert.ok(manifest.$comment, `${app}/custom-sections.json explains the rules in its $comment`);
    const code = read(`apps/${app}/src/custom-sections.tsx`);
    const keys = [...code.matchAll(/^\s*'(custom-[a-z0-9-]+)'\s*:/gm)].map((m) => m[1]).sort();
    assert.deepEqual(keys, r.sections.map((s) => s.type).sort(), `${app}: src/custom-sections.tsx keys match custom-sections.json`);
    assert.match(page, /custom=\{CUSTOM_SECTIONS\}/, `${app}: the home page passes its blocks to <VerticalPortalHome custom={...}>`);
    assert.match(layout, /customTypes=\{loadPortalCustomTypes\(\)\}/, `${app}: the nav knows which blocks exist`);
  }
});

