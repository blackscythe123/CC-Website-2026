import { describe, expect, it } from "vitest";
import { addressReadyToSync, scopeFromSearch, shownAccess } from "./sectionsState";

// Regressions (owner, 2026-11-29): a refresh sent the Sections screen back to AI / ML, and right after
// "Save access" GitHub could still serve the old roles.json for a few seconds, so the saved list vanished.
describe("scopeFromSearch", () => {
  const scopes = ["ai-ml", "full-stack", "club"];
  it("keeps the vertical from the address after a refresh", () => {
    expect(scopeFromSearch("?scope=full-stack", scopes)).toBe("full-stack");
    expect(scopeFromSearch("?type=events&scope=club", scopes)).toBe("club");
  });
  it("falls back to the first allowed vertical for missing or unknown values", () => {
    expect(scopeFromSearch("", scopes)).toBe("ai-ml");
    expect(scopeFromSearch("?scope=cybersecurity", scopes)).toBe("ai-ml");
    expect(scopeFromSearch("?scope=full-stack", [])).toBe("");
  });
});

describe("shownAccess", () => {
  it("shows what the save returned while GitHub still serves the old file", () => {
    const confirmed = { "hall-of-fame": ["isha666"], events: ["a"] };
    expect(shownAccess({}, confirmed)).toEqual(confirmed);
  });
  it("uses the server's copy when nothing was just saved, or once it has caught up", () => {
    expect(shownAccess({ events: ["a"] }, null)).toEqual({ events: ["a"] });
    expect(shownAccess({ events: ["A"] }, { events: ["a"] })).toEqual({ events: ["A"] });
  });
});

describe("addressReadyToSync", () => {
  it("the_address_is_not_rewritten_before_scope_type_and_team_are_all_restored", () => {
    // refresh at ?scope=club&type=people&team=pr: scope is known first, team last
    expect(addressReadyToSync("", "", "", false)).toBe(false);
    expect(addressReadyToSync("club", "", "", false)).toBe(false);
    expect(addressReadyToSync("club", "people", "", true)).toBe(false); // would delete ?team=
    expect(addressReadyToSync("club", "people", "pr", true)).toBe(true);
    expect(addressReadyToSync("ai-ml", "events", "", false)).toBe(true);
  });
});
