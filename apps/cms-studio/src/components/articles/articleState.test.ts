import { describe, expect, it } from "vitest";
import { pendingLabel, pendingRequests, postKey, requestSentMessage, restoreKey } from "./articleState";

describe("pendingRequests", () => {
  it("an_article_with_an_open_unpublish_or_restore_request_is_marked_so_it_cannot_be_requested_twice", () => {
    const p = pendingRequests([{ title: "chore(ai-ml): unpublish my-post" }, { title: "feat(ai-ml): restore My Old Post" }, { title: "feat(ai-ml): Something new" }]);
    expect(p.unpublish.has(postKey("ai-ml", "my-post"))).toBe(true);
    expect(p.restore.has(restoreKey("ai-ml", "my old post"))).toBe(true);
    expect(p.unpublish.size).toBe(1);
  });
  it("what_was_just_sent_here_is_kept_while_github_still_lags", () => {
    const sent = { unpublish: new Set([postKey("full-stack", "a")]), restore: new Set<string>() };
    expect(pendingRequests([], sent).unpublish.has("full-stack/a")).toBe(true);
  });
});

describe("wording", () => {
  it("labels_and_toasts_use_plain_words_and_never_a_raw_address_or_pr_number", () => {
    expect(pendingLabel("unpublish")).toBe("Unpublish requested");
    expect(pendingLabel("restore")).toBe("Restore requested");
    const m = requestSentMessage("unpublish", "Hello", 12);
    expect(m).toContain("request #12");
    expect(m).not.toMatch(/https?:|PR #|pull request/i);
  });
});
