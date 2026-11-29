import { describe, expect, it } from "vitest";
import { accessChanged } from "./sectionsState";
import { everyoneHas, hasAccess, setAccess, setPersonAccess, setSectionAccess, strayLogins } from "./accessGrid";

const TYPES = ["events", "projects", "resources"];

describe("access grid to draft", () => {
  it("ticking_a_cell_adds_the_person_to_that_section_only", () => {
    const d = setAccess({}, "events", "Asha", true);
    expect(d).toEqual({ events: ["Asha"] });
    expect(hasAccess(d, "events", "asha")).toBe(true);
    expect(hasAccess(d, "projects", "asha")).toBe(false);
  });
  it("clearing_a_cell_removes_the_person_ignoring_letter_case_and_keeps_others", () => {
    const d = setAccess({ events: ["Asha", "ravi"], projects: ["Asha"] }, "events", "ASHA", false);
    expect(d).toEqual({ events: ["ravi"], projects: ["Asha"] });
  });
  it("ticking_twice_never_lists_a_person_twice_and_unneeded_changes_return_the_same_draft", () => {
    const d = setAccess({ events: ["Asha"] }, "events", "asha", true);
    expect(d.events).toEqual(["Asha"]);
    const base = { events: ["Asha"] };
    expect(setAccess(base, "events", "asha", true)).toBe(base);
    expect(setAccess(base, "projects", "asha", false)).toBe(base);
  });
  it("does_not_change_the_draft_it_was_given", () => {
    const base = { events: ["Asha"] };
    setAccess(base, "events", "Asha", false);
    setAccess(base, "events", "Ravi", true);
    expect(base).toEqual({ events: ["Asha"] });
  });
  it("a_row_and_a_column_can_be_set_at_once", () => {
    const row = setPersonAccess({}, TYPES, "Asha", true);
    expect(TYPES.every((t) => hasAccess(row, t, "Asha"))).toBe(true);
    const col = setSectionAccess(row, "events", ["Ravi", "Asha"], true);
    expect(col.events).toEqual(["Asha", "Ravi"]);
    expect(everyoneHas(col, "events", ["Asha", "Ravi"])).toBe(true);
    expect(everyoneHas(col, "projects", ["Asha", "Ravi"])).toBe(false);
    expect(everyoneHas(col, "events", [])).toBe(false);
    expect(setPersonAccess(col, TYPES, "Asha", false).projects).toEqual([]);
  });
  it("a_grid_edit_that_is_undone_leaves_the_draft_equal_to_what_is_saved", () => {
    const saved = { events: ["Asha"] };
    const edited = setAccess(saved, "projects", "Ravi", true);
    expect(accessChanged(saved, edited)).toBe(true);
    expect(accessChanged(saved, setAccess(edited, "projects", "ravi", false))).toBe(false);
  });
  it("people_with_access_who_are_not_in_the_grid_are_reported_so_they_are_not_dropped", () => {
    expect(strayLogins({ events: ["Gone", "asha"], projects: ["gone"] }, TYPES, [{ login: "Asha" }])).toEqual(["Gone"]);
  });
});
