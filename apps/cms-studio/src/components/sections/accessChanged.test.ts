import { describe, expect, it } from "vitest";
import { accessChanged } from "./ManagePanels";

// Owner request (2026-11-29): access is edited on screen and saved with one "Save access" button,
// which is only enabled when the list really differs from what is stored.
describe("accessChanged", () => {
  it("no change when only order, case or empty lists differ", () => {
    expect(accessChanged({}, {})).toBe(false);
    expect(accessChanged({ events: ["a", "B"] }, { events: ["b", "A"] })).toBe(false);
    expect(accessChanged({}, { events: [] })).toBe(false);
  });
  it("adding or removing someone is a change", () => {
    expect(accessChanged({}, { "hall-of-fame": ["isha666"] })).toBe(true);
    expect(accessChanged({ events: ["a"] }, { events: [] })).toBe(true);
  });
});
