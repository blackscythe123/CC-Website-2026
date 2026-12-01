import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROLE_ABOUT, ROLE_LABEL, chipTag, filterCandidates, roleOptionText } from "./shared";
import { DESIGNATION_TITLES, resolveDesignation } from "./bulkParse";
import { avatarInitials } from "../ui/avatarInitials";

const read = (rel: string) => readFileSync(resolve(__dirname, "../../..", rel), "utf8");

describe("known_contributor_chips_show_their_status_and_filter_as_you_type", () => {
  it("every_status_from_the_roles_api_gets_a_visible_tag", () => {
    expect(chipTag("Super Admin").label).toBe("Superadmin");
    expect(chipTag("Vertical Head").label).toBe("Head");
    expect(chipTag("Deputy").label).toBe("Deputy");
    expect(chipTag("Member").label).toBe("Member");
    expect(chipTag("Applicant (vertical_head)").label).toBe("Applied");
    expect(chipTag("Collaborator").label).toBe("No role");
    expect(chipTag("Invited Contributor").label).toBe("No role");
    expect(chipTag(undefined).label).toBe("No role");
  });
  it("typing_narrows_the_chips_by_login_name_or_tag", () => {
    const list = [
      { login: "ann", name: "Ann Rao", status: "Member" },
      { login: "bob", status: "Collaborator" },
      { login: "cy", status: "Applicant (member)" },
    ];
    expect(filterCandidates(list, "")).toHaveLength(3);
    expect(filterCandidates(list, "@AN").map((c) => c.login)).toEqual(["ann"]);
    expect(filterCandidates(list, "rao").map((c) => c.login)).toEqual(["ann"]);
    expect(filterCandidates(list, "applied").map((c) => c.login)).toEqual(["cy"]);
    expect(filterCandidates(list, "no role").map((c) => c.login)).toEqual(["bob"]);
    expect(filterCandidates(list, "bob", {}).length).toBe(1);
    expect(filterCandidates([{ login: "dee", status: "Member" }], "diana", { dee: "Diana P" }).length).toBe(1);
  });
});

describe("the_role_pickers_explain_what_each_role_can_do_from_one_list", () => {
  it("every_role_has_a_description_and_the_option_text_uses_it", () => {
    for (const r of Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[]) expect(ROLE_ABOUT[r].length).toBeGreaterThan(3);
    expect(roleOptionText("member")).toBe("Member: write articles");
  });
  it("the_apply_form_and_the_assign_card_read_the_shared_descriptions_not_their_own_copies", () => {
    const apply = read("src/components/people/Applications.tsx");
    const assign = read("src/components/people/AssignRoleCard.tsx");
    expect(apply).toContain("roleOptionText");
    expect(apply).not.toContain("write articles");
    expect(assign).toContain("ROLE_ABOUT");
    expect(assign).not.toContain("write articles");
  });
});

describe("bulk_add_explains_designations_from_the_parsers_own_list", () => {
  it("every_listed_title_resolves_to_the_role_it_is_listed_under", () => {
    for (const [role, titles] of Object.entries(DESIGNATION_TITLES)) for (const t of titles) expect(resolveDesignation(t), t).toBe(role);
  });
  it("the_screen_reads_the_parsers_list_and_links_to_the_people_section", () => {
    const panel = read("src/components/people/BulkAddPanel.tsx");
    expect(panel).toContain("DESIGNATION_TITLES");
    expect(panel).toContain('"/admin/sections?scope=club&type=people"');
    expect(panel).toContain("href={PEOPLE_SECTION_HREF}");
    expect(panel).not.toContain("Open <strong>Sections</strong>, then Club, then People");
  });
});

describe("real_names_show_next_to_logins_through_one_shared_component", () => {
  it("team_cards_applications_chips_and_section_access_use_PersonName", () => {
    for (const f of ["people/TeamCards.tsx", "people/Applications.tsx", "people/AssignRoleCard.tsx", "sections/ManagePanels.tsx"]) {
      expect(read(`src/components/${f}`), f).toContain("PersonName");
    }
  });
  it("PersonName_is_exported_from_the_ui_kit_for_the_review_screens", () => {
    expect(read("src/components/ui/index.ts")).toContain('PersonName } from "./PersonName"');
  });
  it("initials_never_start_with_an_at_sign", () => {
    expect(avatarInitials("@ann")).toBe("AN");
    expect(avatarInitials("mock-bob")).toBe("BO");
  });
});

describe("the_add_fields_check_the_github_account_first", () => {
  it("pr_heads_add_waits_for_a_found_account_and_both_forms_share_the_one_check", () => {
    const panels = read("src/components/sections/ManagePanels.tsx");
    expect(panels).toContain("AddByUsername");
    const field = read("src/components/people/AddByUsername.tsx");
    expect(field).toContain("useGithubAccount");
    expect(field).toContain("NO_ACCOUNT_MESSAGE");
    expect(field).toContain("canAdd(");
    expect(field).toMatch(/disabled=\{!ready/);
    expect(read("src/components/people/AssignRoleCard.tsx")).toContain("useGithubAccount");
  });
});
