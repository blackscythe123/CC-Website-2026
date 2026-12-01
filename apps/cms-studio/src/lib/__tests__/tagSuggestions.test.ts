import { describe, expect, it } from "vitest";
import { buildTagIndex, existingSpelling, suggestTags } from "@/lib/tagSuggestions";
import { addTag, MAX_TAG_LENGTH } from "@/lib/tags";

const posts = [
  { vertical: "full-stack", tags: ["Redis", "nextjs", "web"] },
  { vertical: "full-stack", tags: ["redis", "React"] },
  { vertical: "ai-ml", tags: ["Redis", "RAG", "react"] },
  { vertical: "ai-ml", tags: ["rag", "transformers", "x".repeat(40)] },
  { vertical: "club" },
];
const index = buildTagIndex(posts);

describe("tag suggestions", () => {
  it("tags_that_differ_only_by_case_are_one_suggestion_with_the_most_used_spelling", () => {
    expect(index.filter((e) => e.tag.toLowerCase() === "redis")).toHaveLength(1);
    expect(index.find((e) => e.tag.toLowerCase() === "redis")?.tag).toBe("Redis");
    expect(index.find((e) => e.tag.toLowerCase() === "redis")?.count).toBe(3);
  });
  it("overlong_tags_are_never_suggested", () => {
    expect(index.some((e) => e.tag.length > MAX_TAG_LENGTH)).toBe(false);
  });
  it("matching_is_case_insensitive_and_prefix_matches_come_first", () => {
    expect(suggestTags(index, "RE", [], "full-stack")).toEqual(["Redis", "react"]);
    expect(suggestTags(index, "ag", [], "ai-ml")).toEqual(["rag"].map((t) => index.find((e) => e.tag.toLowerCase() === t)!.tag));
  });
  it("the_chosen_verticals_tags_come_before_other_verticals", () => {
    expect(suggestTags(index, "", [], "ai-ml").slice(0, 2)).toEqual(["rag", "Redis"]);
    expect(suggestTags(index, "r", [], "full-stack")[0]).toBe("Redis");
    expect(suggestTags(index, "r", [], "ai-ml").indexOf("rag")).toBeLessThan(suggestTags(index, "r", [], "ai-ml").indexOf("react"));
  });
  it("tags_already_on_the_post_are_not_suggested_again", () => {
    expect(suggestTags(index, "red", ["redis"], "full-stack")).toEqual([]);
  });
  it("picking_a_suggestion_inserts_the_existing_spelling", () => {
    expect(addTag([], existingSpelling(index, "REDIS"))).toEqual(["Redis"]);
    expect(addTag([], existingSpelling(index, "#new-thing"))).toEqual(["new-thing"]);
  });
});
