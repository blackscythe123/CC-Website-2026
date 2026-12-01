import { verticalLabel } from "@/lib/verticals";

/** Shown instead of a date: the real date is set on the day the post is published, not today. */
export const CARD_DATE_NOTE = "Date set when published";

export interface CardPreviewInput {
  title: string;
  summary: string;
  tags: string[];
  vertical: string;
  coverImage: string;
  coverAlt?: string;
  readMinutes?: number;
}

/** What the site's blog card shows for this post (same fields as the newspaper card in the portals). */
export function cardPreviewModel(input: CardPreviewInput) {
  const title = input.title.trim();
  return {
    category: verticalLabel(input.vertical).toUpperCase(),
    title: title || "Untitled article",
    untitled: !title,
    excerpt: input.summary.trim(),
    meta: `${Math.max(1, input.readMinutes ?? 1)} min read | ${CARD_DATE_NOTE}`,
    tags: input.tags,
    cover: input.coverImage || null,
    coverAlt: (input.coverAlt ?? "").trim() || title,
  };
}
