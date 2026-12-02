import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import ReviewPreviewDrawer, { type PreviewArticle } from "./ReviewPreviewDrawer";
import { approveOutcome } from "./approveOutcome";
import { changeKind } from "./changeKind";
import { FULL_NAME } from "@/lib/repo";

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
    expect(html).toContain("https://ai.ssncc.in/posts/post");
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

// Bug 2026-12-03 (request #96): uploads live only on the request's branch until it is published, so the
// preview loaded /uploads/... from the CMS's own host and every picture was broken.
describe("the review preview's images", () => {
  const sha = "c".repeat(40);
  const withImages: PreviewArticle = {
    ...article, headSha: sha, coverImage: "/uploads/1-cover.webp",
    markdownBody: "Text\n\n![A meme](/uploads/2-meme.webp)\n\n![Elsewhere](https://example.com/x.png)",
  };
  const raw = (file: string) => `https://raw.githubusercontent.com/${FULL_NAME}/${sha}/apps/main-portal/public/uploads/${file}`;

  it("a_request_preview_shows_images_that_only_exist_on_its_branch", () => {
    const html = render({ article: withImages });
    expect(html).toContain(`src="${raw("1-cover.webp")}"`);
    expect(html).toContain(`src="${raw("2-meme.webp")}"`);
    expect(html).not.toMatch(/src="\/uploads\//);
    expect(html).toContain('src="https://example.com/x.png"');
  });

  it("a_preview_without_a_known_version_loads_uploads_from_the_main_site_not_the_cms", () => {
    const html = render({ article: { ...withImages, headSha: undefined } });
    expect(html).not.toMatch(/src="\/uploads\//);
    expect(html).not.toContain("raw.githubusercontent.com");
    expect(html).toMatch(/src="https:\/\/[^"]+\/uploads\/2-meme\.webp"/);
  });
});
