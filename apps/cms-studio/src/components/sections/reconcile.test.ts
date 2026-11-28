import { describe, expect, it } from "vitest";
import { reconcileRequests } from "./reconcile";
import type { SectionRequest } from "./RequestsList";

// Regression (browser pass 2026-11-28): GitHub's list of open pull requests lags a few seconds behind a change,
// so right after Save the new request was missing, and after Withdraw/Publish the closed one stayed listed.
const req = (n: number): SectionRequest => ({
  pullNumber: n,
  title: `r${n}`,
  author: "a",
  branch: `section/ai-ml/events-x-${n}`,
  headSha: "s",
  url: "u",
  createdAt: "2026-11-28T00:00:00Z",
  ci: "waiting",
  ciMessage: null,
  check: { ok: true, kind: "content", scope: "ai-ml", type: "events", slug: "x", status: "added" },
});

describe("reconcileRequests", () => {
  it("shows a just-saved request before GitHub lists it, without duplicating it once it does", () => {
    expect(reconcileRequests([req(1)], { added: [req(2)], closed: [] }).map((r) => r.pullNumber)).toEqual([2, 1]);
    expect(reconcileRequests([req(2), req(1)], { added: [req(2)], closed: [] }).map((r) => r.pullNumber)).toEqual([2, 1]);
  });
  it("hides a withdrawn or published request even while GitHub still lists it", () => {
    expect(reconcileRequests([req(1), req(2)], { added: [], closed: [2] }).map((r) => r.pullNumber)).toEqual([1]);
    expect(reconcileRequests([], { added: [req(3)], closed: [3] })).toEqual([]);
  });
  it("prefers GitHub's fresher copy (e.g. updated site-check status) over the remembered one", () => {
    const fresh = { ...req(2), ci: "ready" as const };
    expect(reconcileRequests([fresh], { added: [req(2)], closed: [] })[0].ci).toBe("ready");
  });
});
