import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, articleMd, type World } from "./harness";
import { runBulkUnpublish, summarizeUnpublish } from "@/components/articles/articlesBulk";

// Bulk unpublish sends one normal unpublish request per article (see articlesBulk.ts for why not one shared
// request). These tests run the page's helper against the real route handlers.
let w: World;
const AI = (slug: string) => `content/verticals/ai-ml/posts/${slug}.md`;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
  w.fake.push("main", { [AI("second-ai-post")]: articleMd({ title: "Second AI Post", vertical: "ai-ml", author: "h1" }) }, { author: "h1" });
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const send = (login: string) => async (p: { vertical: string; slug: string }) => {
  const r = await w.call(login, "DELETE", "/api/posts/manage", { vertical: p.vertical, slug: p.slug });
  return { ok: r.status < 300, status: r.status, data: r.json };
};
const posts = [
  { vertical: "ai-ml", slug: "existing-ai-post", title: "Existing AI Post", canDelete: true },
  { vertical: "ai-ml", slug: "second-ai-post", title: "Second AI Post", canDelete: true },
];

describe("bulk unpublish", () => {
  it("a_head_sends_one_removal_only_request_per_article_and_main_stays_untouched_until_each_is_approved", async () => {
    const before = w.mainTip();
    const results = await runBulkUnpublish(posts, send("h1"));
    expect(results.map((r) => r.outcome)).toEqual(["sent", "sent"]);
    expect(summarizeUnpublish(results)).toBe("2 unpublish requests sent");
    expect(w.mainTip()).toBe(before);
    const pulls = results.map((r) => w.fake.pull(r.pullNumber!));
    expect(new Set(pulls.map((p) => p.headRef)).size).toBe(2);
    expect(w.fake.changedFiles(pulls[0].headRef)).toEqual([{ filename: AI("existing-ai-post"), status: "removed" }]);
    expect(w.fake.changedFiles(pulls[1].headRef)).toEqual([{ filename: AI("second-ai-post"), status: "removed" }]);

    // each one is approved on its own and gets the normal single-article merge subject
    for (const r of results) expect((await w.review("h1", r.pullNumber!, "approve")).json.merged).toBe(true);
    expect(w.fake.readFile("main", AI("existing-ai-post"))).toBeNull();
    expect(w.fake.readFile("main", AI("second-ai-post"))).toBeNull();
    const subjects = w.fake.history("main").slice(0, 2).map((c) => c.message.split("\n")[0]);
    expect(subjects).toEqual([`chore(ai-ml): unpublish second-ai-post (#${results[1].pullNumber})`, `chore(ai-ml): unpublish existing-ai-post (#${results[0].pullNumber})`]);
  });

  it("people_who_may_not_unpublish_get_a_refusal_for_every_article_and_nothing_is_written", async () => {
    for (const u of ["d1", "m1", "h2", "x1"]) {
      const results = await runBulkUnpublish(posts, send(u));
      expect(results.every((r) => r.outcome === "refused"), u).toBe(true);
    }
    expect(w.fake.pulls).toHaveLength(0);
    expect(w.fake.mutations()).toHaveLength(0);
  });

  it("a_mixed_selection_sends_what_is_allowed_and_refuses_the_rest_per_article", async () => {
    const mixed = [...posts, { vertical: "full-stack", slug: "existing-web-post", title: "Existing Web Post", canDelete: true }, { vertical: "ai-ml", slug: "no-such-post", title: "Gone", canDelete: true }];
    const results = await runBulkUnpublish(mixed, send("h1"));
    expect(results.map((r) => r.outcome)).toEqual(["sent", "sent", "refused", "refused"]);
    expect(w.fake.pulls).toHaveLength(2);
    expect(w.fake.readText("main", "content/verticals/full-stack/posts/existing-web-post.md")).toBeTruthy();
  });

  it("recently_unpublished_lists_every_article_removed_in_a_batch_so_each_can_be_restored", async () => {
    const results = await runBulkUnpublish(posts, send("h1"));
    for (const r of results) await w.review("h1", r.pullNumber!, "approve");
    const list = await w.call("h1", "GET", "/api/posts/restore");
    expect(list.status).toBe(200);
    expect((list.json.posts as { slug: string }[]).map((p) => p.slug).sort()).toEqual(["existing-ai-post", "second-ai-post"]);
  });
});
