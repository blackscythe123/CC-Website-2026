// The CMS and CI must agree on which section types a Head can grant, or a grant saved by the CMS would fail CI
// (or CI would accept a grant the CMS ignores). Single list per side, checked here.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GRANTABLE_SECTION_TYPES } from "../../packages/content-schema/src/roles.mjs";
import { VERTICAL_SECTION_TYPES } from "../../packages/content-schema/src/sections.mjs";

test("cms_and_ci_agree_on_grantable_section_types_including_people", () => {
  assert.deepEqual([...GRANTABLE_SECTION_TYPES], [...VERTICAL_SECTION_TYPES, "people"]);
  const cms = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "apps/cms-studio/src/lib/sections-auth.ts"), "utf8");
  assert.match(cms, /export const GRANTABLE_SECTION_TYPES = \[\.\.\.VERTICAL_SECTION_TYPES, "people"\] as const;/);
});
