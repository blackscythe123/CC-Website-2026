import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ClubRoles } from "@/lib/roles";
import { filterTeam, visibleApplications } from "./shared";
import { APPLY_DEFAULT_VERTICAL, applicationReady } from "./Applications";

const roles: ClubRoles = {
  superadmins: ["sa1"],
  vertical_heads: { "ai-ml": ["H1"], "full-stack": ["h2"] },
  deputies: { "ai-ml": ["d1", "d2"] },
  members: { "ai-ml": ["m1"], "full-stack": ["m9"] },
};
const src = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf-8");

describe("team list filter", () => {
  it("searching_matches_logins_and_names_in_any_case", () => {
    const r = filterTeam(roles, "  @h1 ", "all");
    expect(r.vertical_heads["ai-ml"]).toEqual(["H1"]);
    expect(r.vertical_heads["full-stack"]).toEqual([]);
    expect(r.superadmins).toEqual([]);
    const byName = filterTeam(roles, "ASHA", "all", { m9: "Asha Kumar" });
    expect(byName.members["full-stack"]).toEqual(["m9"]);
    expect(byName.members["ai-ml"]).toEqual([]);
  });
  it("the_role_filter_keeps_only_that_role_and_an_empty_search_keeps_everyone", () => {
    const deputies = filterTeam(roles, "", "deputy");
    expect(deputies.deputies["ai-ml"]).toEqual(["d1", "d2"]);
    expect(deputies.members["ai-ml"]).toEqual([]);
    expect(deputies.vertical_heads["ai-ml"]).toEqual([]);
    expect(deputies.superadmins).toEqual([]);
    expect(filterTeam(roles, "", "superadmin").superadmins).toEqual(["sa1"]);
    expect(filterTeam(roles, "", "all")).toEqual(roles);
  });
  it("search_and_role_combine", () => {
    const r = filterTeam(roles, "d2", "member");
    expect(Object.values(r.members).flat()).toEqual([]);
  });
});

describe("applications filter", () => {
  const reqs = [{ status: "pending" }, { status: "approved" }, { status: "rejected" }, { status: "pending" }];
  it("pending_is_the_default_view_and_all_shows_resolved_ones_too", () => {
    expect(visibleApplications(reqs, "pending")).toHaveLength(2);
    expect(visibleApplications(reqs, "all")).toHaveLength(4);
  });
});

describe("apply dialog", () => {
  it("the_vertical_starts_blank_and_must_be_picked", () => {
    expect(APPLY_DEFAULT_VERTICAL).toBe("");
    expect(applicationReady("")).toBe(false);
    expect(applicationReady("not-real")).toBe(false);
    expect(applicationReady("ai-ml")).toBe(true);
    const source = src("src/components/people/Applications.tsx");
    expect(source).not.toMatch(/useState\("ai-ml"\)/);
    expect(source).toContain("Choose a vertical");
  });
});

describe("Team & roles and Sections point at each other", () => {
  it("the_team_screen_says_where_people_page_names_and_photos_are_edited_and_links_there", () => {
    const source = src("src/app/admin/roles/page.tsx");
    expect(source).toContain("Names, titles and photos on the public People page are edited in Sections");
    expect(source).toContain('"/admin/sections?scope=club&type=people"');
    expect(source).toContain("Team &amp; roles");
  });
  it("the_sections_screen_shows_the_reverse_hint_only_for_club_people", () => {
    const source = src("src/app/admin/sections/page.tsx");
    expect(source).toMatch(/scope === "club" && type === "people" \?[\s\S]{0,400}href="\/admin\/roles"/);
  });
});
