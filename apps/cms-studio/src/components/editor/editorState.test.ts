import { describe, expect, it } from "vitest";
import { articleFingerprint, completeSubmission, isSynced, nothingToSubmit } from "./editorState";

const loaded = { title: "A", content: "Body", coverImage: "", summary: "s", tags: ["x"], placement: null };

describe("nothingToSubmit", () => {
  it("submit_edit_and_push_revisions_are_disabled_until_something_changes", () => {
    const fp = articleFingerprint(loaded);
    expect(nothingToSubmit(fp, loaded, "edit")).toBe(true);
    expect(nothingToSubmit(fp, loaded, "revision")).toBe(true);
    expect(nothingToSubmit(fp, { ...loaded, content: "Body 2" }, "edit")).toBe(false);
    expect(nothingToSubmit(fp, { ...loaded, tags: ["x", "y"] }, "revision")).toBe(false);
  });
  it("a_new_post_is_never_blocked_by_this_rule", () => {
    expect(nothingToSubmit(null, loaded, "new")).toBe(false);
    expect(nothingToSubmit(articleFingerprint(loaded), loaded, "new")).toBe(false);
  });
  it("trailing_spaces_and_a_missing_placement_do_not_count_as_a_change", () => {
    const fp = articleFingerprint(loaded);
    expect(nothingToSubmit(fp, { ...loaded, title: "A  ", placement: undefined }, "edit")).toBe(true);
  });
});

describe("isSynced", () => {
  it("sync_to_github_is_disabled_when_the_cloud_copy_matches_and_comes_back_after_an_edit", () => {
    const fp = articleFingerprint(loaded);
    expect(isSynced(fp, loaded)).toBe(true);
    expect(isSynced(fp, { ...loaded, title: "B" })).toBe(false);
    expect(isSynced(null, loaded)).toBe(false);
  });
});

describe("completeSubmission", () => {
  it("a_failure_clearing_the_editor_after_the_request_was_created_is_not_a_submit_error", async () => {
    const order: string[] = [];
    await expect(
      completeSubmission(
        { pullNumber: 5 },
        {
          onCreated: () => order.push("created"),
          clearEditor: async () => {
            order.push("clear");
            throw new Error("indexeddb exploded");
          },
        }
      )
    ).resolves.toBeUndefined();
    expect(order).toEqual(["created", "clear"]);
  });
});
