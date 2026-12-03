// Owner decision 2026-12-02: a vertical's short line lives once, in content/verticals/<v>/about.json (tagline),
// edited in CMS Studio → Sections → About. The main site's sticky note, the card that opens the vertical's site and
// the People page all read it. It started because CP's card and note had drifted apart in two hardcoded copies.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateJsonSection } from "../../packages/content-schema/src/sections.mjs";
import { ALL_VERTICALS } from "../../packages/content-render/src/sections.ts";

const root = path.resolve(import.meta.dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

// Whether a vertical has a tagline is the Head's choice in the CMS, so this never reads the live about.json files
// (bug 2026-12-03, see tests-never-pin-live-content.test.mjs); validate-content checks them on every change.
test("a_vertical_may_leave_its_tagline_empty_and_its_card_still_shows", () => {
  assert.ok(validateJsonSection("about", { version: 1, tagline: "Build things" }).ok);
  assert.ok(validateJsonSection("about", { version: 1, intro: "Who we are." }).ok, "an About with only an introduction is allowed");
  assert.match(read("packages/scrapbook-ui/src/components/VerticalArrival.tsx"), /\{tagline\?<p>/, "the card leaves the line out when there is no tagline");
  assert.ok(ALL_VERTICALS.length >= 8);
});

test("no_vertical_tagline_is_hardcoded_in_the_apps", () => {
  assert.doesNotMatch(read("packages/scrapbook-ui/src/components/VerticalArrival.tsx"), /lines:'/, "arrival card copy");
  const notes = read("apps/main-portal/src/lib/scrapbook-verticals.ts");
  assert.deepEqual([...notes.matchAll(/\{id:'([^']+)'[^}]*lines:\[/g)].map((m) => m[1]), ["pr"], "only the PR note (a club team) keeps its own words");
  const teams = read("packages/scrapbook-ui/src/people-teams.ts");
  assert.deepEqual([...teams.matchAll(/\{ id: "([^"]+)"[^}]*tagline: "/g)].map((m) => m[1]).sort(), ["office-bearers", "pr"], "only club teams keep a tagline in code");
});

test("the_note_the_card_and_people_all_read_the_about_tagline", () => {
  assert.match(read("packages/scrapbook-ui/src/components/VerticalPortalHome.tsx"), /<VerticalArrival slug=\{slug\} tagline=\{data\.about\?\.tagline\}\/>/);
  assert.match(read("apps/main-portal/src/app/page.tsx"), /taglines=\{getVerticalTaglines\(\)\}/);
  const board = read("apps/main-portal/src/components/Verticals.tsx");
  assert.match(board, /taglines\[verticalSlug\(v\.id\)\]/);
  assert.match(board, /<VerticalDeparture slug=\{canonical\(active\)\} tagline=\{taglines\[canonical\(active\)\]\}/);
  assert.match(read("packages/scrapbook-ui/src/people-teams.ts"), /tagline: t\.tagline \?\? taglines\[t\.id\]/);
  assert.match(read("apps/main-portal/src/lib/sections.ts"), /peopleTeams\(taglines,/);
  // The portal always reads about.json, so the card has its words even while the About section is off.
  assert.match(read("packages/content-render/src/sections.ts"), /about: loadJsonSection<AboutConfig>\(contentRoot, vertical, "about"\),/);
});
