import { describe, expect, it } from "vitest";
import { canSelectForUnpublish, filterUnpublished, runBulkUnpublish, summarizeUnpublish } from "./articlesBulk";

const post = (slug: string, o: Partial<{ vertical: string; canDelete: boolean; title: string }> = {}) => ({ vertical: "ai-ml", slug, title: `T ${slug}`, canDelete: true, ...o });

describe("bulk unpublish helpers", () => {
  it("only_articles_you_may_unpublish_and_without_an_open_request_can_be_ticked", () => {
    const open = new Set(["ai-ml/b"]);
    expect(canSelectForUnpublish(post("a"), open)).toBe(true);
    expect(canSelectForUnpublish(post("b"), open)).toBe(false);
    expect(canSelectForUnpublish(post("c", { canDelete: false }), open)).toBe(false);
  });

  it("each_article_is_its_own_request_and_a_refusal_on_one_does_not_stop_the_rest", async () => {
    const sent: string[] = [];
    const results = await runBulkUnpublish([post("a"), post("b"), post("c")], async (p) => {
      sent.push(p.slug);
      if (p.slug === "b") return { ok: false, status: 403, data: { error: "Access Denied" } };
      if (p.slug === "c") throw new Error("offline");
      return { ok: true, status: 200, data: { pullNumber: 7 } };
    });
    expect(sent).toEqual(["a", "b", "c"]);
    expect(results.map((r) => [r.slug, r.outcome])).toEqual([["a", "sent"], ["b", "refused"], ["c", "refused"]]);
    expect(results[0].pullNumber).toBe(7);
    expect(results[1].message).toBe("Access Denied");
    expect(summarizeUnpublish(results)).toBe("1 unpublish request sent, 2 refused");
  });

  it("recently_unpublished_can_be_searched_by_title_address_and_vertical", () => {
    const list = [
      { vertical: "ai-ml", slug: "intro-to-gpt", title: "Intro" },
      { vertical: "full-stack", slug: "css-tips", title: "CSS Tips" },
    ];
    expect(filterUnpublished(list, "", "all")).toHaveLength(2);
    expect(filterUnpublished(list, "gpt", "all").map((p) => p.slug)).toEqual(["intro-to-gpt"]);
    expect(filterUnpublished(list, "css", "all").map((p) => p.slug)).toEqual(["css-tips"]);
    expect(filterUnpublished(list, "", "full-stack").map((p) => p.slug)).toEqual(["css-tips"]);
    expect(filterUnpublished(list, "intro", "full-stack")).toEqual([]);
  });
});
