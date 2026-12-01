import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import ReviewPreviewDrawer, { type PreviewArticle } from "./ReviewPreviewDrawer";
import { approveOutcome } from "./approveOutcome";
import { changeKind } from "./changeKind";

// The real Drawer is a browser portal; render its header actions and body in place instead.
vi.mock("@/components/ui", async (orig) => {
  const real = await orig<typeof import("@/components/ui")>();
  return { ...real, Drawer: ({ open, headerActions, children }: any) => (open ? createElement("div", null, headerActions, children) : null) };
});

const pr: ReviewPr = {
  number: 5, title: "t", author: "m1", authorAvatar: "", vertical: "ai-ml", createdAt: "2026-11-01T10:00:00Z",
  htmlUrl: "", body: "", branch: "draft/ai-ml/post-1", headSha: "a".repeat(40), approvers: [], changesRequested: false, latestFeedback: "", reviews: [],
};
const article: PreviewArticle = { title: "Post", markdownBody: "Hi", author: "m1", vertical: "ai-ml", pullNumber: 5, headSha: "b".repeat(40), kind: "publish", isEdit: true, slug: "post" };
const outcome = approveOutcome({ viewerRole: "deputy", authorRole: "member", approvers: [], deputies: ["d1"], viewer: "d1", author: "m1", isMine: false });
const render = (o: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(ReviewPreviewDrawer, {
      article, pr, canReview: true, isMine: false, hasApproved: false, approving: false, onClose: () => {}, onApprove: () => {}, onRequestChanges: () => {}, outcome,
      change: changeKind({ kind: "publish", isEdit: true, vertical: "ai-ml", slug: "post" }), ...o,
    })
  );

describe("the review drawer", () => {
  it("the_drawer_names_the_kind_of_change_links_the_live_page_and_says_what_approve_does", () => {
    const html = render({});
    expect(html).toContain("Edit of a live article");
    expect(html).toContain("https://cc-ai-ml-portal.vercel.app/posts/post");
    expect(html).toContain("Approve (1 of 2 deputy approvals)");
    expect(html).toContain("only records your approval");
  });

  it("a_stale_drawer_offers_load_the_latest_version_and_explains_the_disabled_buttons", () => {
    const html = render({ stale: true, onLoadLatest: () => {} });
    expect(html).toContain("Load the latest version");
    expect(html).toContain("Load the latest version first");
    expect(render({ stale: false })).not.toContain("Load the latest version");
  });
});
