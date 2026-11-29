import { describe, expect, it } from "vitest";
import type { ClubRoles } from "@/lib/roles";
import { actorFromRoles, parseBulkRoles, previewRows } from "./bulkParse";

// The owner's real paste: 16 lines like "3. Ramcharan S - OSS - Lead - Ramcharan-Swaminathan".
const roles: ClubRoles = {
  superadmins: ["sa1"],
  vertical_heads: { "ai-ml": ["h1"], "full-stack": ["h2"] },
  deputies: { "ai-ml": ["d1"] },
  members: { "ai-ml": ["m1"] },
};
const sa = actorFromRoles(roles, "sa1");

describe("bulk paste parser", () => {
  it("reads_the_owners_numbered_line_format", () => {
    const [r] = parseBulkRoles("3. Ramcharan S - OSS - Lead - Ramcharan-Swaminathan");
    expect(r).toMatchObject({ name: "Ramcharan S", vertical: "open-source", team: "open-source", designation: "Lead", role: "vertical_head", login: "Ramcharan-Swaminathan", problems: [] });
  });

  it("maps_every_vertical_alias_the_owner_listed", () => {
    const v = (t: string) => parseBulkRoles(`A B - ${t} - Member - abc`)[0].vertical;
    expect(v("OSS")).toBe("open-source");
    expect(v("SSN HACKS")).toBe("ssnhacks");
    expect(v("AR/VR game development")).toBe("ar-vr-game-dev");
    expect(v("Design")).toBe("design-ui-ux");
    expect(v("CP")).toBe("competitive-programming");
    expect(v("Cyber")).toBe("cybersecurity");
    expect(v("Cybersecurity")).toBe("cybersecurity");
    expect(v("Full Stack")).toBe("full-stack");
    expect(v("AI/ML")).toBe("ai-ml");
    expect(v("ai-ml")).toBe("ai-ml");
  });

  it("office_bearers_get_no_vertical_role_only_a_people_team", () => {
    for (const t of ["Office Bearers", "Office Bearer"]) {
      const [r] = parseBulkRoles(`Asha - ${t} - Lead - asha`);
      expect(r).toMatchObject({ vertical: null, team: "office-bearers", role: null, problems: [] });
    }
  });

  it("maps_designations_and_leaves_office_titles_without_a_role", () => {
    const role = (d: string) => parseBulkRoles(`A B - OSS - ${d} - abc`)[0].role;
    expect(role("Lead")).toBe("vertical_head");
    expect(role("head")).toBe("vertical_head");
    expect(role("Subhead")).toBe("deputy");
    expect(role("Sub Lead")).toBe("deputy");
    expect(role("SubLead")).toBe("deputy");
    expect(role("Deputy")).toBe("deputy");
    expect(role("MEMBER")).toBe("member");
    expect(role("President")).toBeNull();
    expect(role("Vice President")).toBeNull();
  });

  it("tolerates_extra_spaces_case_the_at_sign_and_en_dashes", () => {
    const [r] = parseBulkRoles("  12)   asha   k  –  oss  –  lead  –  @Asha-K  ");
    expect(r).toMatchObject({ name: "asha k", vertical: "open-source", role: "vertical_head", login: "Asha-K", problems: [] });
  });

  it("joins_a_row_that_was_broken_across_lines_with_numbering", () => {
    const rows = parseBulkRoles("1. Asha K - OSS -\nLead - asha-k\n2. Ben R\n- Design - Member - benr");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Asha K", login: "asha-k", role: "vertical_head" });
    expect(rows[1]).toMatchObject({ name: "Ben R", vertical: "design-ui-ux", login: "benr" });
  });

  it("joins_a_broken_row_without_numbering_once_it_has_four_parts", () => {
    const rows = parseBulkRoles("Asha K - OSS\n- Lead - asha-k\nBen R - Design - Member - benr");
    expect(rows.map((r) => r.login)).toEqual(["asha-k", "benr"]);
  });

  it("a_github_link_is_reduced_to_the_username", () => {
    expect(parseBulkRoles("A B - OSS - Member - https://github.com/some-one/")[0].login).toBe("some-one");
  });

  it("a_name_that_contains_a_dash_keeps_it", () => {
    const [r] = parseBulkRoles("Mary - Jane Smith - OSS - Member - mj");
    expect(r).toMatchObject({ name: "Mary - Jane Smith", login: "mj", vertical: "open-source" });
  });

  it("reports_unreadable_rows_instead_of_guessing", () => {
    const [short, vertical, user] = parseBulkRoles("1. Only A Name\n2. Zed - Underwater Basket Weaving - Lead - zed\n3. Q - OSS - Lead - not a user");
    expect(short.problems[0]).toMatch(/four parts/i);
    expect(vertical.problems[0]).toMatch(/Unknown vertical/);
    expect(user.problems.join(" ")).toMatch(/valid GitHub username/);
  });
});

describe("bulk preview statuses", () => {
  const status = (text: string, r: ClubRoles = roles, exists: Record<string, boolean> = {}, actor = sa) =>
    previewRows(parseBulkRoles(text), r, actor, exists).map((p) => p.status);

  it("valid_and_people_only", () => {
    expect(status("A - OSS - Member - aa\nB - Office Bearers - President - bb")).toEqual(["valid", "people_only"]);
  });
  it("already_has_that_role", () => {
    expect(status("A - AI/ML - Member - m1")).toEqual(["already"]);
  });
  it("would_replace_an_existing_head_and_names_them", () => {
    const [p] = previewRows(parseBulkRoles("A - AI/ML - Lead - newbie"), roles, sa);
    expect(p).toMatchObject({ status: "replace_head", replaces: ["h1"], blocked: false });
  });
  it("two_heads_for_one_vertical_in_the_paste_are_errors", () => {
    const p = previewRows(parseBulkRoles("A - OSS - Lead - aa\nB - OSS - Head - bb"), roles, sa);
    expect(p.map((x) => [x.status, x.blocked])).toEqual([
      ["two_heads", true],
      ["two_heads", true],
    ]);
  });
  it("unknown_vertical_unknown_user_and_duplicates_are_blocked", () => {
    expect(status("A - Basket Weaving - Lead - aa\nB - OSS - Member - ghost\nC - OSS - Member - cc\nD - OSS - Deputy - CC", roles, { ghost: false })).toEqual([
      "unknown_vertical",
      "unknown_user",
      "valid",
      "duplicate",
    ]);
  });
  it("a_head_may_only_add_to_their_own_vertical_and_never_a_head", () => {
    const head = actorFromRoles(roles, "h1");
    expect(status("A - AI/ML - Member - aa\nB - AI/ML - Sub Lead - bb\nC - Full Stack - Member - cc\nD - AI/ML - Lead - dd", roles, {}, head)).toEqual([
      "valid",
      "valid",
      "not_allowed",
      "not_allowed",
    ]);
  });
  it("a_superadmin_target_is_left_alone", () => {
    expect(status("A - OSS - Member - sa1")).toEqual(["superadmin"]);
  });
});
