import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";

let w: World;
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
});

const preview = async (login: string, pull: number) => {
  const r = await w.call(login, "GET", `/api/posts/reviews?previewPullNumber=${pull}`);
  expect(r.status).toBe(200);
  return r.json.article as { isEdit: boolean; kind: string; slug: string; baseAuthorUsername?: string };
};

describe("the review preview says whether the request is new or an edit of a live article", () => {
  it("a_new_article_preview_says_it_is_not_an_edit", async () => {
    const s = await w.submit("m1", { title: "Brand New Post", cover: false });
    const a = await preview("h1", s.pull);
    expect(a.kind).toBe("publish");
    expect(a.isEdit).toBe(false);
    expect(a.slug).toBe("brand-new-post");
  });

  it("an_edit_of_a_live_article_preview_says_it_is_an_edit_and_names_the_live_author", async () => {
    const s = await w.submit("m1", { vertical: "ai-ml", slug: "existing-ai-post", title: "Existing AI Post (fixed)", body: "Fixed.", cover: false, editPublished: true });
    expect(s.status).toBe(200);
    const a = await preview("h1", s.pull);
    expect(a.isEdit).toBe(true);
    expect(a.slug).toBe("existing-ai-post");
    expect(a.baseAuthorUsername).toBe("h1");
  });

  it("an_unpublish_request_preview_counts_as_a_change_to_a_live_article", async () => {
    const r = await w.call("h1", "DELETE", "/api/posts/manage", { vertical: "ai-ml", slug: "existing-ai-post" });
    const a = await preview("h1", r.json.pullNumber);
    expect(a.kind).toBe("unpublish");
    expect(a.isEdit).toBe(true);
    expect(a.slug).toBe("existing-ai-post");
  });
});
