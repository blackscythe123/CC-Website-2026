// Owner decision 2026-12-01: roles.json gains office_bearers (Superadmin-managed) and club_section_editors
// (a Superadmin grants a single club section). CI must accept valid lists and refuse malformed ones.
import test from "node:test";
import assert from "node:assert/strict";
import { validateRolesJson } from "../../packages/content-schema/src/roles.mjs";

const base = { superadmins: ["sa"], vertical_heads: {}, deputies: {}, members: {} };

test("valid_office_bearers_and_club_grants_pass_ci", () => {
  assert.deepEqual(validateRolesJson({ ...base, office_bearers: ["ob-one"], club_section_editors: { events: ["g"], leaderboard: ["g2"] } }), []);
});

test("malformed_office_bearers_or_club_grants_fail_ci", () => {
  const msg = (j) => validateRolesJson({ ...base, ...j }).join(" | ");
  assert.match(msg({ office_bearers: ["bad name"] }), /office_bearers/);
  assert.match(msg({ office_bearers: "ob" }), /office_bearers/);
  assert.match(msg({ club_section_editors: { people: ["g"] } }), /club_section_editors/, "People is never a club grant");
  assert.match(msg({ club_section_editors: { nonsense: ["g"] } }), /club_section_editors/);
  assert.match(msg({ club_section_editors: { events: "g" } }), /club_section_editors/);
  assert.match(msg({ club_section_editors: [] }), /club_section_editors/);
});
