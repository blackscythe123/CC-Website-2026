import { describe, expect, it } from "vitest";
import { CLUB_SECTION_TYPES } from "@coding-club/content-schema/sections";
import { assignRole, cloneRoles, normalizeClubRoles, pruneSectionEditors, removeRole } from "../roles";
import { canManageSections, editableTargets, sectionEditorRole } from "../sections-auth";
import { couldSeeSectionScope } from "../sections-pipeline";

// Owner decision 2026-12-01: Office Bearers edit every club section (not People) and switch club sections on/off;
// a Superadmin may also grant a person one club section. Only Superadmins appoint Office Bearers or grant.
const roles = normalizeClubRoles({
  superadmins: ["sa"],
  vertical_heads: { "ai-ml": ["h"] },
  deputies: { "ai-ml": ["d"] },
  members: { "ai-ml": ["m"] },
  pr_heads: ["p"],
  office_bearers: ["ob"],
  club_section_editors: { events: ["g"], roadmap: ["g2"] },
});
const club = (type: string, team?: string) => ({ scope: "club", type: type as never, team });

describe("club access roles", () => {
  it("an_office_bearer_can_edit_and_switch_club_sections_but_not_grant_access", () => {
    for (const t of CLUB_SECTION_TYPES.filter((x) => x !== "people")) expect(sectionEditorRole(roles, "ob", club(t))).toBe("office_bearer");
    expect(canManageSections(roles, "ob", "club")).toBe(true);
    expect(canManageSections(roles, "ob", "ai-ml")).toBe(false);
    expect(canManageSections(roles, "g", "club")).toBe(false);
    expect(canManageSections(roles, "sa", "club")).toBe(true);
    expect(sectionEditorRole(roles, "sa", club("events"))).toBe("superadmin");
  });

  it("office_bearers_get_no_people_page_access", () => {
    for (const team of ["office-bearers", "pr", "ai-ml"]) expect(sectionEditorRole(roles, "ob", club("people", team))).toBeNull();
    expect(editableTargets(roles, "ob", ["ai-ml"]).find((t) => t.scope === "club")?.types).not.toContain("people");
  });

  it("a_club_grantee_edits_only_the_granted_club_section", () => {
    expect(sectionEditorRole(roles, "g", club("events"))).toBe("editor");
    expect(sectionEditorRole(roles, "G", club("events"))).toBe("editor");
    expect(sectionEditorRole(roles, "g", club("roadmap"))).toBeNull();
    expect(sectionEditorRole(roles, "g", club("people", "pr"))).toBeNull();
    expect(sectionEditorRole(roles, "g2", club("roadmap"))).toBe("editor");
    expect(editableTargets(roles, "g", ["ai-ml"])).toEqual([{ scope: "club", types: ["events"], manage: false }]);
    // Heads, Deputies and plain people get nothing in the club by being in a vertical.
    expect(sectionEditorRole(roles, "h", club("events"))).toBeNull();
    expect(sectionEditorRole(roles, "x", club("events"))).toBeNull();
  });

  it("people_rules_are_unchanged_for_pr_heads_and_vertical_heads", () => {
    expect(sectionEditorRole(roles, "p", club("people", "pr"))).toBe("pr_head");
    expect(sectionEditorRole(roles, "h", club("people", "ai-ml"))).toBe("vertical_head");
    expect(sectionEditorRole(roles, "p", club("events"))).toBeNull();
  });

  it("office_bearers_and_club_grants_survive_every_roles_write", () => {
    expect(roles.office_bearers).toEqual(["ob"]);
    expect(roles.club_section_editors).toEqual({ events: ["g"], roadmap: ["g2"] });
    expect(cloneRoles(roles).office_bearers).toEqual(["ob"]);
    expect(cloneRoles(roles).club_section_editors).toEqual({ events: ["g"], roadmap: ["g2"] });
    const cloned = cloneRoles(roles);
    cloned.office_bearers!.push("z");
    expect(roles.office_bearers).toEqual(["ob"]);
    const assigned = assignRole(roles, "newbie", "member", "ai-ml");
    expect(assigned.office_bearers).toEqual(["ob"]);
    expect(assigned.club_section_editors).toEqual({ events: ["g"], roadmap: ["g2"] });
    const removed = removeRole(roles, "m", "member", "ai-ml");
    expect(removed.office_bearers).toEqual(["ob"]);
    expect(removed.club_section_editors).toEqual({ events: ["g"], roadmap: ["g2"] });
    // Grants need no vertical membership, so the prune never drops them.
    expect(pruneSectionEditors(roles).club_section_editors).toEqual({ events: ["g"], roadmap: ["g2"] });
  });

  it("club_grants_keep_only_real_club_sections_and_valid_logins", () => {
    const r = normalizeClubRoles({ superadmins: ["sa"], office_bearers: ["a", "A", "bad name"], club_section_editors: { people: ["x"], events: ["g", "G", "no good"], nope: ["y"], roadmap: [] } });
    expect(r.office_bearers).toEqual(["a"]);
    expect(r.club_section_editors).toEqual({ events: ["g"] });
  });

  it("a_club_section_request_is_visible_to_office_bearers_and_grantees", () => {
    expect(couldSeeSectionScope(roles, "ob", "club")).toBe(true);
    expect(couldSeeSectionScope(roles, "g", "club")).toBe(true);
    expect(couldSeeSectionScope(roles, "x", "club")).toBe(false);
  });
});
