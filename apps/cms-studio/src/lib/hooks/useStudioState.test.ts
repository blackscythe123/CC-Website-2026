import { describe, expect, it } from "vitest";
import { CONFIRMED_TTL_MS, createLatestGuard, nextConfirmed, rereadQuery, shouldOpenFromAddress, fingerprint, readQueryParam, unchangedSince, withConfirmed, withQueryParam } from "./useStudioState";

// Shared rules for every Studio screen (owner, 2026-11-29): no empty saves, a refresh keeps your place,
// and a save that worked never looks lost because GitHub's reads lag behind.
describe("query state", () => {
  it("reads a parameter, falling back for missing or unknown values", () => {
    expect(readQueryParam("?tab=mine", "tab", "needs", ["needs", "mine"])).toBe("mine");
    expect(readQueryParam("?tab=evil", "tab", "needs", ["needs", "mine"])).toBe("needs");
    expect(readQueryParam("", "vertical", "ai-ml")).toBe("ai-ml");
  });
  it("writes a parameter and drops it when it's the default", () => {
    expect(withQueryParam("https://s.example/admin/reviews?x=1", "tab", "mine")).toBe("/admin/reviews?x=1&tab=mine");
    expect(withQueryParam("https://s.example/admin/reviews?tab=mine", "tab", "needs", "needs")).toBe("/admin/reviews");
  });
});

describe("unchangedSince", () => {
  it("ignores key order, surrounding spaces and undefined fields", () => {
    expect(unchangedSince({ a: "x", b: [1, 2] }, { b: [1, 2], a: " x ", c: undefined })).toBe(true);
    expect(fingerprint({ a: 1 })).toBe(fingerprint({ a: 1 }));
  });
  it("sees real edits, including list order", () => {
    expect(unchangedSince({ a: "x" }, { a: "y" })).toBe(false);
    expect(unchangedSince({ l: [1, 2] }, { l: [2, 1] })).toBe(false);
  });
});

describe("withConfirmed", () => {
  it("shows the confirmed write until the server's copy matches it", () => {
    expect(withConfirmed({ n: 1 }, { n: 2 })).toEqual({ n: 2 });
    expect(withConfirmed({ n: 2 }, { n: 2 })).toEqual({ n: 2 });
    expect(withConfirmed({ n: 1 }, null)).toEqual({ n: 1 });
  });
});

describe("the just-saved overlay never hides someone else's later change", () => {
  const mine = { events: ["a"] };
  it("nextConfirmed_clears_once_the_server_matches", () => {
    expect(nextConfirmed(mine, { events: [] }, 1000, 1500)).toEqual(mine); // server still lagging
    expect(nextConfirmed(mine, { events: ["a"] }, 1000, 1500)).toBeNull(); // caught up
  });
  it("nextConfirmed_expires_so_the_server_wins", () => {
    expect(nextConfirmed(mine, { events: [] }, 1000, 1000 + CONFIRMED_TTL_MS - 1)).toEqual(mine);
    expect(nextConfirmed(mine, { events: [] }, 1000, 1000 + CONFIRMED_TTL_MS)).toBeNull();
  });
  it("a_newer_server_list_from_someone_else_is_shown_after_expiry", () => {
    const theirs = { events: ["a", "b"] };
    const shown = (now: number) => nextConfirmed(mine, theirs, 0, now) ?? theirs;
    expect(shown(1000)).toEqual(mine); // within the window the lagging-read protection applies
    expect(shown(CONFIRMED_TTL_MS + 1)).toEqual(theirs); // afterwards the server's list (with their change) is what Save starts from
  });
  it("nextConfirmed_has_nothing_to_apply_when_nothing_was_saved", () => {
    expect(nextConfirmed(null, {}, 0, 1)).toBeNull();
  });
});

describe("only the latest request applies its answer", () => {
  it("latest_guard_ignores_an_older_response", () => {
    const g = createLatestGuard();
    const first = g.begin();
    const second = g.begin();
    expect(g.isLatest(first)).toBe(false);
    expect(g.isLatest(second)).toBe(true);
  });
});

describe("the address is followed when it changes under a screen", () => {
  it("rereadQuery_picks_up_a_new_query_and_ignores_an_unchanged_one", () => {
    expect(rereadQuery("needs", "?tab=mine", "tab", "needs", ["needs", "mine"])).toBe("mine");
    expect(rereadQuery("mine", "?tab=mine", "tab", "needs", ["needs", "mine"])).toBeNull();
    expect(rereadQuery("mine", "", "tab", "needs", ["needs", "mine"])).toBe("needs"); // back to the default
    expect(rereadQuery("needs", "?tab=evil", "tab", "needs", ["needs", "mine"])).toBeNull();
  });
});

describe("opening a request from the address", () => {
  it("opening_a_preview_marks_it_so_the_address_effect_does_not_fetch_it_twice", () => {
    expect(shouldOpenFromAddress(null, "5", false)).toBe(true);
    expect(shouldOpenFromAddress("5", "5", false)).toBe(false); // openPreview marked it before setting ?pr=5
    expect(shouldOpenFromAddress(null, "5", true)).toBe(false); // list not read yet
    expect(shouldOpenFromAddress("5", "6", false)).toBe(true);
    expect(shouldOpenFromAddress(null, "", false)).toBe(false);
  });
});
