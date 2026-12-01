import { describe, expect, it } from "vitest";
import { approveOutcome, approvedToast, bulkApproveConfirm } from "./approveOutcome";

const base = { viewerRole: "deputy" as const, authorRole: "member" as const, approvers: [] as string[], deputies: ["d1", "d2", "d3"], viewer: "d1", author: "m1", isMine: false };

describe("approve says what it will do", () => {
  it("approve_button_says_whether_it_publishes_or_records_a_vote", () => {
    // first deputy on a member post: only a vote
    const first = approveOutcome(base);
    expect(first.publishesNow).toBe(false);
    expect(first.label).toBe("Approve (1 of 2 deputy approvals)");
    // second deputy: this one completes the quorum
    const second = approveOutcome({ ...base, viewer: "d2", approvers: ["d1"] });
    expect(second.publishesNow).toBe(true);
    expect(second.label).toBe("Approve and publish");
    // a head or a superadmin always publishes at once
    expect(approveOutcome({ ...base, viewerRole: "vertical_head" }).publishesNow).toBe(true);
    expect(approveOutcome({ ...base, viewerRole: "superadmin" }).label).toBe("Approve and publish");
  });

  it("only_deputy_approvals_count_toward_the_two_needed", () => {
    // an approver who is not a deputy (or the author) must not make a deputy's click publish
    expect(approveOutcome({ ...base, approvers: ["x9"] }).publishesNow).toBe(false);
    expect(approveOutcome({ ...base, approvers: ["m1"] }).publishesNow).toBe(false);
    expect(approveOutcome({ ...base, approvers: ["D2"] }).publishesNow).toBe(true);
  });

  it("publishing_your_own_work_is_labelled_publish", () => {
    expect(approveOutcome({ ...base, viewerRole: "vertical_head", isMine: true }).label).toBe("Publish");
  });

  it("an_edit_of_a_live_article_is_judged_by_the_live_authors_role_too", () => {
    // member edits a head's article: deputies cannot approve it at all
    const o = approveOutcome({ ...base, liveAuthorRole: "vertical_head" });
    expect(o.allowed).toBe(false);
    expect(approveOutcome({ ...base, viewerRole: "vertical_head", liveAuthorRole: "vertical_head" }).publishesNow).toBe(true);
  });

  it("the_toast_states_the_outcome_plainly", () => {
    expect(approvedToast({ merged: true, title: "Intro to Git" })).toBe("Published. \"Intro to Git\" is now on the website.");
    const t = approvedToast({ merged: false, title: "Intro to Git", outcome: approveOutcome(base) });
    expect(t).toBe("Approval recorded. 1 of 2 deputy approvals so far. One more deputy, a head or a superadmin publishes it.");
  });

  it("bulk_approve_confirm_says_how_many_publish_now", () => {
    const rows = [approveOutcome(base), approveOutcome({ ...base, viewerRole: "vertical_head" }), approveOutcome({ ...base, viewerRole: "vertical_head" })];
    expect(bulkApproveConfirm(rows)).toBe("3 requests selected. 2 will publish now. 1 will only record your approval.");
    expect(bulkApproveConfirm([rows[1]])).toBe("1 request selected. It will publish now.");
  });
});
