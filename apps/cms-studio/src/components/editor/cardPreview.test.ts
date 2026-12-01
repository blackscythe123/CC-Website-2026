import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cardPreviewModel } from "@/lib/cardPreview";
import PostCardPreview from "./PostCardPreview";
import ArticlePreview from "./ArticlePreview";

const post = { title: "Learn Redis", summary: "Caching in ten minutes.", tags: ["redis", "cache"], vertical: "full-stack", coverImage: "/uploads/a.png", coverAlt: "A server rack" };

describe("the card preview", () => {
  it("shows_cover_title_summary_tags_and_vertical_like_the_blog_card", () => {
    const html = renderToStaticMarkup(createElement(PostCardPreview, post));
    expect(html).toContain("Learn Redis");
    expect(html).toContain("Caching in ten minutes.");
    expect(html).toContain("#redis");
    expect(html).toContain('src="/uploads/a.png"');
    expect(html).toContain('alt="A server rack"');
    expect(html).toContain(cardPreviewModel(post).category);
  });
  it("the_preview_date_reads_date_set_when_published_not_todays_date", () => {
    expect(cardPreviewModel(post).meta).toContain("Date set when published");
    const article = renderToStaticMarkup(
      createElement(ArticlePreview, { authorName: "A", authorLogin: "a", selectedVertical: "full-stack", title: "T", coverImage: "", html: "" })
    );
    expect(article).toContain("Date set when published");
    expect(article).not.toContain(String(new Date().getFullYear()));
  });
  it("without_a_cover_the_card_says_so_and_without_alt_text_the_title_describes_the_image", () => {
    expect(renderToStaticMarkup(createElement(PostCardPreview, { ...post, coverImage: "" }))).toContain("No cover image");
    expect(cardPreviewModel({ ...post, coverAlt: "  " }).coverAlt).toBe("Learn Redis");
  });
});
