// Regression (found 2026-11-28 in the browser pass): the main site's nav linked to sections the home page didn't
// render. The nav and the home page must come from the same list (now driven by content/club/sections.json).
import test from "node:test";
import assert from "node:assert/strict";
import { homePages } from "../../packages/scrapbook-ui/src/home-pages.ts";

test("the nav follows the club's switched-on sections (a missing club config shows blogs, projects and the fixed pages)", () => {
  const all = ["home", "about", "verticals", "projects", "events", "blogs", "people", "roadmap", "join"];
  assert.deepEqual(homePages({ clubSections: ["events", "roadmap", "people"] }).map(([id]) => id), all);
  assert.deepEqual(homePages({ clubSections: [] }).map(([id]) => id), all.filter((id) => !["events", "people", "roadmap"].includes(id)));
});

test("the home page and the nav use the same list", async () => {
  const fs = await import("node:fs");
  const read = (f) => fs.readFileSync(new URL(`../../apps/main-portal/src/${f}`, import.meta.url), "utf8");
  assert.match(read("components/ScrollHome.tsx"), /homePages\(/);
  assert.match(read("components/SiteNavbar.tsx"), /homePages\(/);
  assert.doesNotMatch(read("components/SiteNavbar.tsx"), /const pages=\[\['home'/);
});
