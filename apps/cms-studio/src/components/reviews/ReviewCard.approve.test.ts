import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import ReviewCard from "./ReviewCard";
import { approveOutcome } from "./approveOutcome";
import { changeKind } from "./changeKind";

const pr: ReviewPr = {
  number: 5, title: "feat(ai-ml): Post", author: "m1", authorAvatar: "", vertical: "ai-ml", createdAt: "2026-11-01T10:00:00Z",
  htmlUrl: "", body: "", branch: "draft/ai-ml/post-1", headSha: "a".repeat(40), approvers: [], changesRequested: false, latestFeedback: "", reviews: [],
};
const outcome = approveOutcome({ viewerRole: "deputy", authorRole: "member", approvers: [], deputies: ["d1"], viewer: "d1", author: "m1", isMine: false });
const render = (o: { blockedReason?: string | null; change?: ReturnType<typeof changeKind> }) =>
  renderToStaticMarkup(
    createElement(ReviewCard, {
      pr, progress: { text: "0/2", tone: "neutral" }, isMine: false, canReview: true, hasApproved: false, approving: false, previewing: false,
      onPreview: () => {}, onApprove: () => {}, onRequestChanges: () => {}, outcome, ...o,
    })
  );

describe("the review card", () => {
  it("approve_on_the_card_is_off_with_a_visible_reason_until_the_preview_was_opened", () => {
    const html = render({ blockedReason: "Open the preview first" });
    expect(html).toContain("Open the preview first");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>).)*Approve \(1 of 2 deputy approvals\)/);
    const open = render({ blockedReason: null });
    expect(open).not.toContain("Open the preview first");
    expect(open).toContain("only records your approval");
  });

  it("the_card_shows_what_kind_of_change_it_is", () => {
    expect(render({ change: changeKind({ kind: "unpublish", vertical: "ai-ml", slug: "x" }) })).toContain("Removes this article from the website");
  });
});
