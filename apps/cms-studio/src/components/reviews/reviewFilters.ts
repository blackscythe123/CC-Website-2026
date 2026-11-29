import type { ReviewPr } from "@/lib/hooks/useReviewQueue";

export type ReviewKind = "new" | "edit" | "unpublish" | "track";
export const REVIEW_KINDS: readonly ReviewKind[] = ["new", "edit", "unpublish", "track"];
export const KIND_LABELS: Record<ReviewKind, string> = {
  new: "New article",
  edit: "Edit",
  unpublish: "Unpublish",
  track: "Learning track",
};

export type ReviewSort = "oldest" | "newest";
export const REVIEW_SORTS: readonly ReviewSort[] = ["oldest", "newest"];

/**
 * What a request is, read from the title and draft name the Studio gives it (display only: the server
 * re-classifies from the real files before anything is approved).
 */
export function reviewKind(pr: Pick<ReviewPr, "kind" | "title" | "branch">): ReviewKind {
  if (pr.kind === "track" || pr.branch.startsWith("track/")) return "track";
  if (/^chore\([a-z0-9-]+\): unpublish\b/.test(pr.title) || /\/unpublish-/.test(pr.branch)) return "unpublish";
  if (/^fix\([a-z0-9-]+\): edit\b/.test(pr.title)) return "edit";
  return "new";
}

export interface ReviewFilters {
  vertical: string; // "all" or a vertical slug
  author: string; // "all" or a login
  kind: string; // "all" or a ReviewKind
  sort: ReviewSort;
}

export const DEFAULT_FILTERS: ReviewFilters = { vertical: "all", author: "all", kind: "all", sort: "oldest" };

export function filterReviews(prs: ReviewPr[], f: ReviewFilters): ReviewPr[] {
  const out = prs.filter(
    (p) =>
      (f.vertical === "all" || p.vertical === f.vertical) &&
      (f.author === "all" || p.author.toLowerCase() === f.author.toLowerCase()) &&
      (f.kind === "all" || reviewKind(p) === f.kind)
  );
  // Oldest first by default: the request that has waited longest comes first. Ties keep the request number order.
  const dir = f.sort === "newest" ? -1 : 1;
  return out.sort((a, b) => dir * (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.number - b.number));
}

/** The values the filter menus offer (from the requests on this tab). */
export function filterOptions(prs: ReviewPr[]): { verticals: string[]; authors: string[]; kinds: ReviewKind[] } {
  const verticals = [...new Set(prs.map((p) => p.vertical))].sort();
  const authors = [...new Set(prs.map((p) => p.author.toLowerCase()))].sort();
  const present = new Set(prs.map(reviewKind));
  return { verticals, authors, kinds: REVIEW_KINDS.filter((k) => present.has(k)) };
}

export function hasActiveFilters(f: ReviewFilters): boolean {
  return f.vertical !== "all" || f.author !== "all" || f.kind !== "all";
}
