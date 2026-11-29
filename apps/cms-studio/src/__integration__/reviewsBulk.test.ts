import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeWorld, type World } from "./harness";
import { runBulkReview, summarizeBulk, type BulkAction, type BulkResult } from "@/components/reviews/reviewBulk";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { checksCache } from "@/lib/checksCache";
import * as checksRoute from "@/app/api/posts/checks/route";

// Bulk review = the page sends the normal review request once per selected request. These tests drive the
// page's own helper (runBulkReview) against the real route handlers, so every per-item rule is the server's.
let w: World;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** What the Reviews page does: take the list as the reviewer sees it, send each request with its listed version. */
async function bulk(login: string, numbers: number[], action: BulkAction, reason = ""): Promise<BulkResult[]> {
  const list = (await w.call(login, "GET", "/api/posts/reviews")).json.prs as ReviewPr[];
  const picked = numbers.map((n) => list.find((p) => p.number === n)!).filter(Boolean);
  expect(picked).toHaveLength(numbers.length);
  return runBulkReview(picked, action, async (pr) => {
    const r = await w.call(login, "POST", "/api/posts/reviews", { pullNumber: pr.number, action, expectedHeadSha: pr.headSha, ...(action === "reject" ? { reason } : {}) });
    return { ok: r.status >= 200 && r.status < 300, status: r.status, data: r.json };
  });
}

describe("bulk approve keeps every per-item rule", () => {
  it("member_posts_need_two_deputies_each_and_the_results_say_so_per_item", async () => {
    const a = await w.submit("m1", { title: "Post A", cover: false });
    const b = await w.submit("m1", { title: "Post B", cover: false });
    expect(a.status).toBe(200);

    const first = await bulk("d1", [a.pull, b.pull], "approve");
    expect(first.map((r) => r.outcome)).toEqual(["recorded", "recorded"]);
    expect(first[0].message).toMatch(/second deputy/);
    expect(w.fake.pull(a.pull).merged).toBe(false);
    expect(w.fake.pull(b.pull).merged).toBe(false);

    // the same deputy again adds nothing: still one of two
    const again = await bulk("d1", [a.pull], "approve");
    expect(again[0].outcome).toBe("recorded");
    expect(w.fake.pull(a.pull).merged).toBe(false);

    const second = await bulk("d2", [a.pull, b.pull], "approve");
    expect(second.map((r) => r.outcome)).toEqual(["published", "published"]);
    expect(w.fake.pull(a.pull).merged).toBe(true);
    expect(w.fake.pull(b.pull).merged).toBe(true);
    expect(summarizeBulk(second)).toBe("2 published");
  });

  it("a_deputy_cannot_bulk_approve_their_own_request_but_the_others_in_the_batch_still_go_through", async () => {
    const own = await w.submit("d1", { title: "Deputy Post", cover: false });
    const theirs = await w.submit("m1", { title: "Member Post", cover: false });
    const results = await bulk("d1", [own.pull, theirs.pull], "approve");
    expect(results[0].outcome).toBe("refused");
    expect(results[0].message).toMatch(/own request/i);
    expect(results[1].outcome).toBe("recorded");
    expect(w.fake.pull(own.pull).merged).toBe(false);
    expect(summarizeBulk(results)).toBe("1 approval recorded, 1 refused");
  });

  it("a_deputy_cannot_publish_another_deputys_post_in_bulk_but_a_head_can", async () => {
    const p = await w.submit("d2", { title: "Deputy Two Post", cover: false });
    const asDeputy = await bulk("d1", [p.pull], "approve");
    expect(asDeputy[0].outcome).toBe("refused");
    expect(w.fake.pull(p.pull).merged).toBe(false);
    const asHead = await bulk("h1", [p.pull], "approve");
    expect(asHead[0].outcome).toBe("published");
  });

  it("requests_in_a_vertical_the_reviewer_does_not_lead_are_refused_per_item", async () => {
    const mine = await w.submit("m1", { title: "In AI", cover: false });
    const list = (await w.call("sa1", "GET", "/api/posts/reviews")).json.prs as ReviewPr[];
    const target = list.find((p) => p.number === mine.pull)!;
    // h2 only leads full-stack: even if their page somehow listed it, the server refuses
    const r = await runBulkReview([target], "approve", async (pr) => {
      const x = await w.call("h2", "POST", "/api/posts/reviews", { pullNumber: pr.number, action: "approve", expectedHeadSha: pr.headSha });
      return { ok: x.status < 300, status: x.status, data: x.json };
    });
    expect(r[0].outcome).toBe("refused");
    expect(w.fake.pull(mine.pull).merged).toBe(false);
  });

  it("an_item_that_changed_after_the_list_loaded_is_refused_as_stale_and_not_approved", async () => {
    const a = await w.submit("m1", { title: "Stale One", cover: false });
    const b = await w.submit("m1", { title: "Fresh One", cover: false });
    const list = (await w.call("h1", "GET", "/api/posts/reviews")).json.prs as ReviewPr[];
    // the author pushes a new version of A after the reviewer's list was read
    const rev = await w.submit("m1", { title: "Stale One", cover: false, pullNumber: a.pull, existingBranch: a.branch, body: "Changed after listing." });
    expect(rev.status).toBe(200);
    const results = await runBulkReview(
      [list.find((p) => p.number === a.pull)!, list.find((p) => p.number === b.pull)!],
      "approve",
      async (pr) => {
        const x = await w.call("h1", "POST", "/api/posts/reviews", { pullNumber: pr.number, action: "approve", expectedHeadSha: pr.headSha });
        return { ok: x.status < 300, status: x.status, data: x.json };
      }
    );
    expect(results.map((r) => r.outcome)).toEqual(["refused", "published"]);
    expect(w.fake.pull(a.pull).merged).toBe(false);
    expect(w.fake.pull(b.pull).merged).toBe(true);
  });

  it("a_request_whose_site_checks_have_not_passed_is_refused_not_published", async () => {
    const a = await w.submit("m1", { title: "Checks Pending", cover: false });
    const b = await w.submit("m1", { title: "Checks Green", cover: false });
    w.fake.ciStatus.set(w.fake.headSha(a.pull), "in_progress");
    const results = await bulk("h1", [a.pull, b.pull], "approve");
    expect(results.map((r) => r.outcome)).toEqual(["refused", "published"]);
    expect(results[0].message).toMatch(/site checks/i);
    expect(w.fake.pull(a.pull).merged).toBe(false);
  });
});

describe("bulk request changes", () => {
  it("one_shared_reason_is_saved_on_each_request_and_a_blank_reason_is_refused_by_the_server", async () => {
    const a = await w.submit("m1", { title: "Needs Work A", cover: false });
    const b = await w.submit("m2", { title: "Needs Work B", cover: false });
    const done = await bulk("d1", [a.pull, b.pull], "reject", "Please add a cover image.");
    expect(done.map((r) => r.outcome)).toEqual(["changes_sent", "changes_sent"]);
    for (const n of [a.pull, b.pull]) {
      const entry = await w.listEntry("d1", n);
      expect(entry.changesRequested).toBe(true);
      expect(entry.latestFeedback).toContain("Please add a cover image.");
      expect(w.fake.pull(n).merged).toBe(false);
    }
    const blank = await bulk("d1", [a.pull], "reject", "");
    expect(blank[0].outcome).toBe("refused");
  });
});

describe("the site checks watcher endpoint", () => {
  const get = async (login: string) => {
    checksCache.clear(); // each read here must see GitHub as it is now (the cache itself is tested in checksWatch.test.ts)
    const req = new NextRequest("http://localhost:3001/api/posts/checks", { headers: { authorization: `Bearer ${w.fake.tokenFor(login)}` } });
    const res = await checksRoute.GET(req);
    return { status: res.status, json: (await res.json()) as any };
  };

  it("lists_the_authors_own_requests_and_ones_a_reviewer_could_publish_with_the_state_of_their_checks", async () => {
    const a = await w.submit("m1", { title: "Waiting Post", cover: false });
    const b = await w.submit("m2", { title: "Ready Post", cover: false });
    w.fake.ciStatus.set(w.fake.headSha(a.pull), "in_progress");

    const author = await get("m1");
    expect(author.status).toBe(200);
    expect(author.json.items).toHaveLength(1);
    expect(author.json.items[0]).toMatchObject({ pullNumber: a.pull, kind: "article", mine: true, ci: "waiting" });

    const head = await get("h1");
    const byPull = Object.fromEntries(head.json.items.map((i: any) => [i.pullNumber, i]));
    expect(byPull[a.pull]).toMatchObject({ ci: "waiting", mine: false });
    expect(byPull[b.pull]).toMatchObject({ ci: "ready" });

    // a head of another vertical and an outsider see none of them
    expect((await get("h2")).json.items).toEqual([]);
    expect((await get("x1")).json.items).toEqual([]);

    w.fake.ciStatus.set(w.fake.headSha(a.pull), "success");
    expect((await get("m1")).json.items[0].ci).toBe("ready");
  });

  it("needs_a_signed_in_user", async () => {
    const res = await checksRoute.GET(new NextRequest("http://localhost:3001/api/posts/checks"));
    expect(res.status).toBe(401);
  });
});
