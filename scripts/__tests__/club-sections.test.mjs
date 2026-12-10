// Owner decision 2026-12-01: the Club (main site) can use every section type a vertical has, plus People.
// Only Events, Roadmap and People are switched on for now (content/club/sections.json); the rest can be turned
// on from the CMS. Blogs are not a club section (the main site has its own blog).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  SECTION_TYPES,
  VERTICAL_SECTION_TYPES,
  CLUB_SECTION_TYPES,
  CLUB_CONFIG_PATH,
  sectionPath,
  parseSectionPath,
  validateSectionsConfig,
} from "../../packages/content-schema/src/sections.mjs";

const repo = path.resolve(import.meta.dirname, "..", "..");

test("every_vertical_section_type_and_people_can_be_used_by_the_club", () => {
  assert.deepEqual([...CLUB_SECTION_TYPES].sort(), [...VERTICAL_SECTION_TYPES, "people"].sort());
  for (const t of CLUB_SECTION_TYPES) assert.ok(SECTION_TYPES[t].scopes.includes("club"), t);
});

test("club_section_paths_round_trip_for_every_type", () => {
  for (const t of CLUB_SECTION_TYPES) {
    const base = sectionPath("club", t, t === "people" ? "pr" : undefined);
    assert.ok(base, `no club path for ${t}`);
    const file = SECTION_TYPES[t].kind === "json" ? base : `${base}zz-item.md`;
    const parsed = parseSectionPath(file);
    assert.equal(parsed?.scope, "club", file);
    assert.equal(parsed?.type, t, file);
  }
  // vertical paths still parse as before
  assert.deepEqual(parseSectionPath("content/verticals/ai-ml/events/x.md"), { scope: "ai-ml", type: "events", slug: "x" });
  assert.deepEqual(parseSectionPath("content/verticals/ai-ml/leaderboard.json"), { scope: "ai-ml", type: "leaderboard" });
  assert.equal(parseSectionPath("content/verticals/ai-ml/people/x.md"), null);
  assert.equal(parseSectionPath("content/club/people/nope/x.md"), null);
});

test("the_club_config_takes_club_types_but_never_blogs", () => {
  assert.equal(validateSectionsConfig({ version: 1, sections: [{ type: "events" }, { type: "people" }, { type: "leaderboard" }] }, "club").ok, true);
  assert.equal(validateSectionsConfig({ version: 1, sections: [{ type: "blogs" }] }, "club").ok, false);
  assert.equal(validateSectionsConfig({ version: 1, sections: [{ type: "people" }] }).ok, false, "people is not a vertical section");
  assert.equal(validateSectionsConfig({ version: 1, sections: [{ type: "blogs" }, { type: "events" }] }).ok, true, "vertical behaviour unchanged");
});

test("the_club_configuration_supports_about_and_other_sections_without_pinning_editorial_choices", () => {
  assert.equal(CLUB_CONFIG_PATH, "content/club/sections.json");
  const cfg = {version:1,sections:[{type:"about"},{type:"events"},{type:"roadmap"},{type:"people"}]};
  assert.equal(validateSectionsConfig(cfg, "club").ok, true);
  assert.equal(validateSectionsConfig({version:1,sections:[]}, "club").ok, true);
});
