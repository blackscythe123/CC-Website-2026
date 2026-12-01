import { describe, expect, it } from "vitest";
import { nextStepsText, whoReviews } from "@/lib/postNextSteps";
import { publicPostUrl } from "@/lib/verticals";

describe("what happens after submitting", () => {
  it("a_member_is_told_the_head_or_two_deputies_review_it", () => {
    expect(nextStepsText({ vertical: "full-stack", slug: "my-post", authorRole: "member" }).waiting).toBe(
      "Your post is waiting for review by the vertical's Head or 2 Deputies."
    );
  });
  it("a_deputy_is_told_the_head_or_a_superadmin_review_it", () => {
    expect(whoReviews("deputy", "ai-ml")).toBe("the vertical's Head or a Superadmin");
  });
  it("club_posts_are_reviewed_by_a_superadmin", () => {
    expect(whoReviews("member", "club")).toBe("a Superadmin");
  });
  it("heads_and_superadmins_are_told_they_can_publish_it_themselves", () => {
    for (const role of ["vertical_head", "superadmin"] as const) {
      expect(nextStepsText({ vertical: "ai-ml", slug: "x", authorRole: role }).waiting).toContain("from Reviews");
    }
  });
  it("the_page_address_is_the_public_post_address", () => {
    expect(nextStepsText({ vertical: "ai-ml", slug: "hello-world", authorRole: "member" }).url).toBe(publicPostUrl("ai-ml", "hello-world"));
  });
});
