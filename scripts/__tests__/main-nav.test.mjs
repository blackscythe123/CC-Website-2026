// Regression (found 2026-11-28 in the browser pass): the main site's nav linked to #section-projects and
// #section-events while those sections had no content and weren't rendered. The nav and the home page
// must come from the same list.
import test from "node:test";
import assert from "node:assert/strict";
import { homePages } from "../../apps/main-portal/src/lib/home-pages.ts";

const none = { projects: false, events: false, people: false, roadmap: false };

test("the main nav only lists home sections that exist", () => {
  assert.deepEqual(homePages(none).map(([id]) => id), ["home", "about", "verticals", "blogs", "join"]);
  assert.deepEqual(
    homePages({ ...none, events: true, roadmap: true }).map(([id]) => id),
    ["home", "about", "verticals", "events", "blogs", "roadmap", "join"]
  );
  assert.equal(homePages({ projects: true, events: true, people: true, roadmap: true }).length, 9);
});

test("the home page and the nav use the same list", async () => {
  const fs = await import("node:fs");
  const read = (f) => fs.readFileSync(new URL(`../../apps/main-portal/src/${f}`, import.meta.url), "utf8");
  assert.match(read("components/ScrollHome.tsx"), /homePages\(/);
  assert.match(read("components/SiteNavbar.tsx"), /homePages\(/);
  assert.doesNotMatch(read("components/SiteNavbar.tsx"), /const pages=\[\['home'/);
});
