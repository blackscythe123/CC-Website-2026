import { describe, expect, it } from "vitest";
import type { ClubRoles } from "@/lib/roles";
import { alreadyHasRole, applyReviewLocally } from "./shared";

const roles = {
  superadmins: ["sa1"],
  vertical_heads: { "ai-ml": ["H1"] },
  deputies: { "ai-ml": ["d1"] },
  members: { "ai-ml": ["m1"] },
  pending_requests: [],
} as unknown as ClubRoles;

describe("alreadyHasRole", () => {
  it("save_role_is_disabled_when_the_person_already_has_that_exact_role", () => {
    expect(alreadyHasRole(roles, "M1", "member", "ai-ml")).toBe(true);
    expect(alreadyHasRole(roles, "h1", "vertical_head", "ai-ml")).toBe(true);
    expect(alreadyHasRole(roles, "sa1", "superadmin", undefined)).toBe(true);
    expect(alreadyHasRole(roles, "m1", "deputy", "ai-ml")).toBe(false);
    expect(alreadyHasRole(roles, "m1", "member", "full-stack")).toBe(false);
    expect(alreadyHasRole(null, "m1", "member", "ai-ml")).toBe(false);
  });
});

describe("applyReviewLocally", () => {
  it("a_reviewed_application_shows_its_new_status_at_once_without_waiting_for_a_re_read", () => {
    const list = [
      { id: "a", status: "pending" },
      { id: "b", status: "pending" },
    ];
    const next = applyReviewLocally(list, "a", "approve", "h1");
    expect(next[0]).toMatchObject({ status: "approved", reviewedBy: "h1" });
    expect(next[1].status).toBe("pending");
    expect(applyReviewLocally(list, "b", "reject", "h1")[1].status).toBe("rejected");
  });
});

import { mergeConfirmedReviews } from "./shared";

describe("mergeConfirmedReviews", () => {
  it("a_stale_re_read_does_not_bring_a_reviewed_application_back_to_pending", () => {
    const stale = [
      { id: "a", status: "pending" },
      { id: "b", status: "pending" },
    ];
    const merged = mergeConfirmedReviews(stale, { a: { status: "approved", reviewedBy: "h1" } });
    expect(merged[0]).toMatchObject({ status: "approved", reviewedBy: "h1" });
    expect(merged[1].status).toBe("pending");
    expect(mergeConfirmedReviews([{ id: "a", status: "rejected" }], { a: { status: "approved", reviewedBy: "h1" } })[0].status).toBe("rejected");
  });
});
