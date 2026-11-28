import { describe, expect, it, vi } from "vitest";
import {
  clearDraftAfterSuccess,
  newTrackRequest,
  nothingChanged,
  parseEditParam,
  reconcileTrackRequests,
  removalNeedsConfirm,
  removeAt,
  reviewsLink,
  savedMessage,
  verticalFromSearch,
} from "./trackState";

const req = (n: number) => newTrackRequest({ pullNumber: n, prUrl: "u", branch: "track/ai-ml/x-1", vertical: "ai-ml", title: `t${n}`, author: "a" });

describe("a_new_request_shows_up_before_github_lists_it", () => {
  it("adds a just-opened request, hides a closed one, and lets GitHub's own copy win", () => {
    expect(reconcileTrackRequests([], { added: [req(5)], closed: [] }).map((r) => r.number)).toEqual([5]);
    expect(reconcileTrackRequests([req(5), req(6)], { added: [], closed: [5] }).map((r) => r.number)).toEqual([6]);
    const own = { ...req(5), title: "from github" };
    expect(reconcileTrackRequests([own], { added: [req(5)], closed: [] })).toEqual([own]);
    expect(reconcileTrackRequests([], { added: [req(5)], closed: [5] })).toEqual([]);
  });
});

describe("the_selected_vertical_and_open_editor_live_in_the_address", () => {
  it("reads only allowed values", () => {
    expect(verticalFromSearch("?vertical=ai-ml", ["full-stack", "ai-ml"])).toBe("ai-ml");
    expect(verticalFromSearch("?vertical=evil", ["full-stack", "ai-ml"])).toBe("full-stack");
    expect(verticalFromSearch("", [])).toBe("");
    expect(parseEditParam("new")).toEqual({ kind: "new" });
    expect(parseEditParam("dsa-sheet")).toEqual({ kind: "slug", slug: "dsa-sheet" });
    expect(parseEditParam("../x")).toEqual({ kind: "none" });
    expect(parseEditParam(null)).toEqual({ kind: "none" });
  });
});

describe("submit_is_disabled_when_nothing_changed", () => {
  it("ignores spaces and key order, sees real edits", () => {
    expect(nothingChanged({ title: "A", topics: [] }, { topics: [], title: " A " })).toBe(true);
    expect(nothingChanged({ title: "A" }, { title: "B" })).toBe(false);
  });
});

describe("a_failed_submit_keeps_the_local_draft", () => {
  it("clears the draft only after the submit succeeded", async () => {
    const clear = vi.fn();
    expect(await clearDraftAfterSuccess(async () => false, clear)).toBe(false);
    expect(clear).not.toHaveBeenCalled();
    expect(await clearDraftAfterSuccess(async () => true, clear)).toBe(true);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(await clearDraftAfterSuccess(async () => true, async () => { throw new Error("idb"); })).toBe(true);
  });
});

describe("removing_anything_with_content_asks_first", () => {
  const empty = { title: "", description: "", items: [] };
  it("asks for an unnamed topic that has resources, text, or a filled subtopic, or placed blogs", () => {
    expect(removalNeedsConfirm(empty, 0)).toBe(false);
    expect(removalNeedsConfirm({ ...empty, items: [{}] }, 0)).toBe(true);
    expect(removalNeedsConfirm({ ...empty, description: "x" }, 0)).toBe(true);
    expect(removalNeedsConfirm({ ...empty, subtopics: [{ ...empty, title: "s" }] }, 0)).toBe(true);
    expect(removalNeedsConfirm(empty, 2)).toBe(true);
  });
});

describe("a_removed_resource_can_be_brought_back", () => {
  it("puts it back where it was", () => {
    const { items, undo } = removeAt(["a", "b", "c"], 1);
    expect(items).toEqual(["a", "c"]);
    expect(undo.restore(items)).toEqual(["a", "b", "c"]);
    expect(undo.restore(["a"])).toEqual(["a", "b"]);
  });
});

describe("track_screens_say_request_not_pr", () => {
  it("toasts and links use plain words", () => {
    for (const m of [savedMessage(true), savedMessage(false)]) expect(m).not.toMatch(/\bPRs?\b|pull request|branch/i);
    expect(reviewsLink(12)).toBe("/admin/reviews?pr=12");
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
describe("track_screens_never_show_pr_wording", () => {
  it("no user-facing string in the Tracks screens says PR, pull request or branch", () => {
    for (const f of ["src/app/admin/tracks/page.tsx", "src/components/tracks/TrackEditor.tsx"]) {
      const code = readFileSync(join(process.cwd(), f), "utf8")
        .split("\n")
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^\s*\{?\/\*/.test(l))
        .join("\n");
      // string literals / JSX text only
      const bad = code.match(/(["'`>])[^"'`<>\n]*(\bPR\b|[Pp]ull request|\bbranch\b)[^"'`<>\n]*/g) || [];
      const real = bad.filter((m) => !/pr\.branch|\.branch\b|branch:|\.test\(/.test(m));
      expect(real, f).toEqual([]);
    }
  });
});
