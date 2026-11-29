import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { bulkEligible, outcomeFor, runBulkReview, summarizeBulk } from "./reviewBulk";
import { DEFAULT_FILTERS, filterOptions, filterReviews, hasActiveFilters, reviewKind } from "./reviewFilters";
import { MAX_RECENT_REASONS, REASON_TEMPLATES, applyReasonText, clearRecentReasons, loadRecentReasons, parseRecent, recentReasonsKey, rememberReason, saveRecentReason } from "./changeReasons";
import { cardActions } from "./ReviewCard";

const pr = (number: number, o: Partial<ReviewPr> = {}): ReviewPr => ({
  number,
  title: `feat(ai-ml): Post ${number}`,
  author: "m1",
  authorAvatar: "",
  vertical: "ai-ml",
  createdAt: `2026-11-0${number}T10:00:00Z`,
  htmlUrl: "",
  body: "",
  branch: `draft/ai-ml/post-${number}-1`,
  headSha: "a".repeat(40),
  approvers: [],
  changesRequested: false,
  latestFeedback: "",
  reviews: [],
  ...o,
});

describe("bulk review eligibility and results", () => {
  it("a_reviewer_cannot_select_their_own_request_or_one_they_already_approved_for_bulk_approve", () => {
    expect(bulkEligible(pr(1), "d1", true)).toBe(true);
    expect(bulkEligible(pr(1, { author: "D1" }), "d1", true)).toBe(false);
    expect(bulkEligible(pr(1, { approvers: ["D1"] }), "d1", true)).toBe(false);
    expect(bulkEligible(pr(1, { approvers: ["d1"] }), "d1", true, "reject")).toBe(true);
    expect(bulkEligible(pr(1), "d1", false)).toBe(false);
    expect(bulkEligible(pr(1, { headSha: "" }), "d1", true)).toBe(false);
  });

  it("each_bulk_result_says_published_recorded_changes_sent_or_refused_with_the_reason", () => {
    expect(outcomeFor("approve", { ok: true, status: 200, data: { merged: true } }).outcome).toBe("published");
    expect(outcomeFor("approve", { ok: true, status: 200, data: { merged: false } })).toMatchObject({ outcome: "recorded", message: expect.stringContaining("second deputy") });
    expect(outcomeFor("reject", { ok: true, status: 200, data: {} }).outcome).toBe("changes_sent");
    expect(outcomeFor("approve", { ok: false, status: 403, data: { error: "You can't approve your own request." } })).toEqual({ outcome: "refused", message: "You can't approve your own request." });
    expect(outcomeFor("approve", { ok: false, status: 409, data: { code: "stale", error: "x" } }).message).toMatch(/changed/);
  });

  it("one_refused_or_failing_request_never_stops_the_others_and_each_is_sent_with_its_own_version", async () => {
    const prs = [pr(1, { headSha: "1".repeat(40) }), pr(2, { headSha: "2".repeat(40) }), pr(3, { headSha: "3".repeat(40) })];
    const seen: string[] = [];
    const results = await runBulkReview(prs, "approve", async (p) => {
      seen.push(`${p.number}:${p.headSha[0]}`);
      if (p.number === 2) throw new Error("network down");
      return { ok: p.number !== 3, status: p.number === 3 ? 403 : 200, data: p.number === 3 ? { error: "nope" } : { merged: true } };
    });
    expect(seen).toEqual(["1:1", "2:2", "3:3"]);
    expect(results.map((r) => r.outcome)).toEqual(["published", "refused", "refused"]);
    expect(summarizeBulk(results)).toBe("1 published, 2 refused");
  });
});

describe("review filters", () => {
  it("kind_is_read_from_the_request_title_and_draft_name", () => {
    expect(reviewKind(pr(1))).toBe("new");
    expect(reviewKind(pr(1, { title: "fix(ai-ml): edit Hello" }))).toBe("edit");
    expect(reviewKind(pr(1, { title: "chore(ai-ml): unpublish hello", branch: "draft/ai-ml/unpublish-hello-12345" }))).toBe("unpublish");
    expect(reviewKind(pr(1, { kind: "track", branch: "track/ai-ml/x-1" }))).toBe("track");
  });

  it("filters_by_vertical_author_and_kind_and_sorts_oldest_first_by_default", () => {
    const list = [
      pr(3, { vertical: "full-stack" }),
      pr(1, { author: "m2" }),
      pr(2, { title: "fix(ai-ml): edit A" }),
    ];
    expect(filterReviews(list, DEFAULT_FILTERS).map((p) => p.number)).toEqual([1, 2, 3]);
    expect(filterReviews(list, { ...DEFAULT_FILTERS, sort: "newest" }).map((p) => p.number)).toEqual([3, 2, 1]);
    expect(filterReviews(list, { ...DEFAULT_FILTERS, vertical: "full-stack" }).map((p) => p.number)).toEqual([3]);
    expect(filterReviews(list, { ...DEFAULT_FILTERS, author: "M2" }).map((p) => p.number)).toEqual([1]);
    expect(filterReviews(list, { ...DEFAULT_FILTERS, kind: "edit" }).map((p) => p.number)).toEqual([2]);
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, kind: "edit" })).toBe(true);
    expect(filterOptions(list)).toEqual({ verticals: ["ai-ml", "full-stack"], authors: ["m1", "m2"], kinds: ["new", "edit"] });
  });

  it("filter_state_is_kept_in_the_address", () => {
    const src = readFileSync("src/app/admin/reviews/page.tsx", "utf8");
    for (const key of ["vertical", "author", "kind", "sort"]) expect(src).toContain(`useQueryState("${key}"`);
  });
});

describe("request changes reasons", () => {
  it("keeps_the_last_five_newest_first_without_duplicates_or_blanks", () => {
    let list: string[] = [];
    for (const r of ["a", "b", "c", "d", "e", "f"]) list = rememberReason(list, r);
    expect(list).toEqual(["f", "e", "d", "c", "b"]);
    expect(list).toHaveLength(MAX_RECENT_REASONS);
    expect(rememberReason(list, "  D ")).toEqual(["D", "f", "e", "c", "b"]);
    expect(rememberReason(list, "   ")).toEqual(list);
  });

  it("templates_fill_an_empty_box_or_add_a_line_and_are_never_added_twice", () => {
    const t = REASON_TEMPLATES[0];
    expect(REASON_TEMPLATES).toContain("Please shorten the summary.");
    expect(applyReasonText("", t)).toBe(t);
    expect(applyReasonText("Fix step 3.", t)).toBe(`Fix step 3.\n${t}`);
    expect(applyReasonText(t, t)).toBe(t);
  });

  it("stored_reasons_that_are_corrupt_are_ignored", () => {
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent(JSON.stringify(["x", 3, "", "y"]))).toEqual(["x", "y"]);
    expect(parseRecent(null)).toEqual([]);
  });
});

describe("review card on phones", () => {
  it("phones_show_approve_and_request_changes_on_the_card_not_only_in_the_drawer", () => {
    expect(cardActions({ isMine: false, canReview: true })).toBe("review");
    expect(cardActions({ isMine: true, canReview: true })).toBe("publish");
    expect(cardActions({ isMine: false, canReview: false })).toBe("none");
    const src = readFileSync("src/components/reviews/ReviewCard.tsx", "utf8");
    const phoneBlock = src.slice(src.indexOf('className="mt-4 flex flex-col gap-2 sm:hidden"'), src.indexOf('className="mt-4 hidden'));
    expect(phoneBlock).toContain("onRequestChanges");
    expect(phoneBlock).toContain("onApprove");
  });
});

describe("saved change reasons belong to one person", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), keys: () => [...m.keys()] };
  };
  it("saved_reasons_are_kept_per_login_so_the_next_reviewer_on_a_shared_browser_does_not_see_them", () => {
    const s = memory();
    saveRecentReason("Alice", "Too long.", s);
    expect(loadRecentReasons("alice", s)).toEqual(["Too long."]);
    expect(loadRecentReasons("bob", s)).toEqual([]);
    expect(recentReasonsKey("Alice")).toBe(recentReasonsKey("alice"));
  });
  it("signing_out_clears_that_persons_saved_reasons_and_the_old_unowned_list", () => {
    const s = memory();
    saveRecentReason("alice", "One.", s);
    saveRecentReason("bob", "Two.", s);
    s.setItem("cms-recent-change-reasons", JSON.stringify(["legacy"]));
    clearRecentReasons("alice", s);
    expect(loadRecentReasons("alice", s)).toEqual([]);
    expect(s.getItem("cms-recent-change-reasons")).toBeNull();
    expect(loadRecentReasons("bob", s)).toEqual(["Two."]);
  });
  it("the_sign_out_path_clears_the_saved_reasons", () => {
    expect(readFileSync("src/components/shell/AccountMenu.tsx", "utf8")).toContain("clearRecentReasons(user.login)");
  });
});
