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
  // Bug (PR #66, 2026-12-01): a request merged on GitHub never shows in GitHub's open list, so the remembered
  // "just saved" card stayed forever, even after Refresh. GitHub lists a new request within seconds, so a
  // remembered card older than REMEMBER_NEW_REQUEST_MS is dropped and GitHub's list wins.
  it("a_remembered_request_that_github_never_lists_is_dropped_after_two_minutes", () => {
    const saved = { ...req(66), createdAt: "2026-12-01T14:00:00Z" };
    const at = (iso: string) => Date.parse(iso);
    expect(reconcileRequests([], { added: [saved], closed: [] }, at("2026-12-01T14:01:00Z")).map((r) => r.pullNumber)).toEqual([66]);
    expect(reconcileRequests([], { added: [saved], closed: [] }, at("2026-12-01T14:19:00Z"))).toEqual([]);
    // while GitHub lists it, its own copy shows regardless of age
    expect(reconcileRequests([saved], { added: [saved], closed: [] }, at("2026-12-01T15:00:00Z")).map((r) => r.pullNumber)).toEqual([66]);
  });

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

describe("the Sections screen uses the time limit", () => {
  it("every_reconcile_call_on_the_sections_screen_passes_the_current_time", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const page = readFileSync(join(__dirname, "..", "..", "app", "admin", "sections", "page.tsx"), "utf8");
    const calls = page.match(/reconcileRequests\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toContain("Date.now()");
  });
});
