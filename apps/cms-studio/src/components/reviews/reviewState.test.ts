import { describe, expect, it } from "vitest";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { afterApproval, afterChangesRequested, afterWithdraw, effectiveTab } from "./reviewState";

const pr = (number: number, approvers: string[] = []): ReviewPr => ({
  number,
  title: "t",
  author: "m1",
  authorAvatar: "",
  vertical: "ai-ml",
  createdAt: "",
  htmlUrl: "",
  body: "",
  branch: "",
  headSha: "x",
  approvers,
  changesRequested: false,
  latestFeedback: "",
  reviews: [],
});

describe("effectiveTab", () => {
  it("a_late_loading_role_does_not_leave_a_reviewer_stuck_on_the_mine_tab", () => {
    expect(effectiveTab("changes", false)).toBe("mine"); // role still loading / not a reviewer
    expect(effectiveTab("changes", true)).toBe("changes"); // role arrived: the address' tab is honoured
    expect(effectiveTab("bogus", true)).toBe("needs");
  });
});

describe("local queue updates", () => {
  it("approving_shows_the_approver_at_once_and_a_merged_request_leaves_the_queue", () => {
    const list = [pr(1), pr(2)];
    expect(afterApproval(list, 1, "d1", false)[0].approvers).toEqual(["d1"]);
    expect(afterApproval(afterApproval(list, 1, "d1", false), 1, "D1", false)[0].approvers).toEqual(["d1"]);
    expect(afterApproval(list, 1, "d1", true).map((p) => p.number)).toEqual([2]);
  });
  it("a_withdrawn_request_disappears_without_waiting_for_a_re_read", () => {
    expect(afterWithdraw([pr(1), pr(2)], 2).map((p) => p.number)).toEqual([1]);
  });
  it("requesting_changes_moves_the_request_to_changes_requested_with_the_feedback", () => {
    const next = afterChangesRequested([pr(1, ["d1"])], 1, "Fix the intro");
    expect(next[0]).toMatchObject({ changesRequested: true, latestFeedback: "Fix the intro", approvers: [] });
  });
});
