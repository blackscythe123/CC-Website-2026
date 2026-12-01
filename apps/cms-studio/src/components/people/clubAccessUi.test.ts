import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLUB_SECTION_TYPES } from "@coding-club/content-schema/sections";
import { clubAccessChanged, clubAccessTypes } from "../sections/sectionsState";

// Owner decision 2026-12-01: Superadmins appoint Office Bearers in Team & roles and grant club sections in Sections;
// Office Bearers switch club sections on/off but see neither of those cards.
const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), "src", rel), "utf-8");
const NO_DASHES = /[–—]/;
const EMOJI = /\p{Extended_Pictographic}/u;

describe("office bearers and club access screens", () => {
  it("a_superadmin_saves_office_bearers_from_team_and_roles", () => {
    const page = read("app/admin/roles/page.tsx");
    expect(page).toContain("OfficeBearersCard");
    const card = read("components/people/OfficeBearersCard.tsx");
    expect(card).toContain("AddByUsername");
    expect(card).toContain("PersonName");
    expect(card).toContain("officeBearers: draft");
    expect(card).toContain('action: "set"');
    expect(card).toContain("Save Office Bearers");
    expect(card).toContain("Undo");
  });

  it("only_superadmins_see_the_office_bearers_card_and_the_club_access_panel", () => {
    expect(read("app/admin/roles/page.tsx")).toMatch(/roleInfo\?\.role === "superadmin" \? <OfficeBearersCard/);
    expect(read("app/admin/sections/page.tsx")).toMatch(/overview\.superadmin && overview\.clubGrants[\s\S]{0,200}<ClubAccessPanel/);
  });

  it("the_club_gets_the_shown_on_the_portal_panel_for_office_bearers_and_superadmins", () => {
    const page = read("app/admin/sections/page.tsx");
    expect(page).not.toMatch(/target\?\.manage && scope !== "club"/);
    expect(page).toMatch(/<ConfigPanel[\s\S]{0,200}scope=\{scope\}/);
    const panels = read("components/sections/ManagePanels.tsx");
    expect(panels).toContain("CLUB_SECTION_TYPES");
    expect(panels).toContain("validateSectionsConfig(payload, scope)");
    expect(panels).toContain("export function ClubAccessPanel");
    expect(panels).toContain("clubGrants: draft");
  });

  it("club_access_lists_every_club_section_except_people", () => {
    expect(clubAccessTypes()).toEqual(CLUB_SECTION_TYPES.filter((t) => t !== "people"));
    expect(clubAccessTypes()).not.toContain("people");
  });

  it("club_access_changes_ignore_order_and_letter_case_and_empty_lists", () => {
    expect(clubAccessChanged({ events: ["A", "b"] }, { events: ["B", "a"], roadmap: [] })).toBe(false);
    expect(clubAccessChanged({ events: ["a"] }, { events: [] })).toBe(true);
  });

  it("the_new_screens_use_plain_words_without_dashes_or_emoji", () => {
    for (const f of ["components/people/OfficeBearersCard.tsx", "components/sections/ManagePanels.tsx"]) {
      const text = read(f);
      expect(text, f).not.toMatch(NO_DASHES);
      expect(text, f).not.toMatch(EMOJI);
    }
  });
});
