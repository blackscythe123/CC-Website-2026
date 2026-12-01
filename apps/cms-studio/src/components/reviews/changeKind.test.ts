import { describe, expect, it } from "vitest";
import { changeKind } from "./changeKind";
import { hasSeenPreview, markPreviewSeen, approveBlockedReason } from "./reviewState";

describe("every request says what kind of change it is", () => {
  it("each_kind_of_change_has_a_clear_label_and_edits_and_removals_link_to_the_live_page", () => {
    expect(changeKind({ kind: "publish", isEdit: false, vertical: "ai-ml", slug: "a" })).toMatchObject({ label: "New article", tone: "info", liveUrl: null });
    const edit = changeKind({ kind: "publish", isEdit: true, vertical: "ai-ml", slug: "a" });
    expect(edit!.label).toBe("Edit of a live article");
    expect(edit!.liveUrl).toBe("https://cc-ai-ml-portal.vercel.app/posts/a");
    const rm = changeKind({ kind: "unpublish", isEdit: true, vertical: "ai-ml", slug: "a" });
    expect(rm).toMatchObject({ label: "Removes this article from the website", tone: "danger" });
    expect(rm!.liveUrl).toBe("https://cc-ai-ml-portal.vercel.app/posts/a");
    expect(changeKind({ kind: "track", isEdit: false, vertical: "ai-ml" })!.label).toBe("New learning track");
    expect(changeKind({ kind: "track", isEdit: true, vertical: "ai-ml" })!.label).toBe("Edit of a learning track");
    expect(changeKind({ kind: "track", isEdit: true, deleting: true, vertical: "ai-ml" })).toMatchObject({ label: "Deletes this learning track", tone: "danger" });
  });

  it("before_the_preview_loads_the_branch_name_still_tells_removals_and_tracks_apart", () => {
    expect(changeKind({ branch: "cms/ai-ml/unpublish-x-12345", vertical: "ai-ml" })?.label).toBe("Removes this article from the website");
    expect(changeKind({ branch: "track/ai-ml/x-1", vertical: "ai-ml" })?.label).toBe("Learning track");
    expect(changeKind({ branch: "draft/ai-ml/x-1", vertical: "ai-ml" })).toBeNull();
  });
});

describe("approve needs the exact version previewed first", () => {
  it("approve_is_blocked_until_the_preview_of_that_exact_version_was_opened", () => {
    let seen = new Set<string>();
    expect(hasSeenPreview(seen, 7, "aaa")).toBe(false);
    expect(approveBlockedReason(seen, 7, "aaa")).toBe("Open the preview first");
    seen = markPreviewSeen(seen, 7, "aaa");
    expect(hasSeenPreview(seen, 7, "aaa")).toBe(true);
    expect(approveBlockedReason(seen, 7, "aaa")).toBeNull();
    // a new commit means the old preview no longer counts
    expect(hasSeenPreview(seen, 7, "bbb")).toBe(false);
    expect(hasSeenPreview(seen, 8, "aaa")).toBe(false);
  });
});
