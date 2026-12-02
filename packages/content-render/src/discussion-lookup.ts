/**
 * Find the GitHub Discussion that holds a page's comments, without GitHub search.
 *
 * giscus finds a discussion by searching for its title. GitHub's search index can lag (minutes on
 * 2026-12-02), so a discussion created by a reader's first reaction looked missing: the box showed
 * "0 reactions" and the next click created a duplicate. The repository's discussion list is not
 * search-backed and shows a new discussion at once, so we look the title up there and hand giscus
 * the discussion number. Any failure returns null and giscus falls back to its own search.
 */
import type { CommentsConfig } from "./index";

/** Stop after this many pages of 100 discussions. */
export const MAX_DISCUSSION_PAGES = 10;

type ListedDiscussion = { number?: unknown; title?: unknown; category?: { node_id?: unknown } | null };
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export function discussionListUrl(repo: string, page: number): string {
  return `https://api.github.com/repos/${repo}/discussions?per_page=100&page=${page}`;
}

/** The oldest discussion in the configured category whose title is exactly the term. */
export function pickDiscussionNumber(list: ListedDiscussion[], config: Pick<CommentsConfig, "categoryId">, term: string): number | null {
  let best: number | null = null;
  for (const d of list) {
    if (d?.title !== term || d.category?.node_id !== config.categoryId) continue;
    if (typeof d.number !== "number" || !Number.isInteger(d.number) || d.number <= 0) continue;
    if (best === null || d.number < best) best = d.number;
  }
  return best;
}

/** Every discussion in the repository (up to MAX_DISCUSSION_PAGES pages), or null when GitHub can't be read. */
export async function listDiscussions(repo: string, fetchImpl: Fetch): Promise<ListedDiscussion[] | null> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  const all: ListedDiscussion[] = [];
  try {
    for (let page = 1; page <= MAX_DISCUSSION_PAGES; page++) {
      const res = await fetchImpl(discussionListUrl(repo, page), { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
      if (!res.ok) return null;
      const items = (await res.json()) as unknown;
      if (!Array.isArray(items)) return null;
      all.push(...(items as ListedDiscussion[]));
      if (items.length < 100) break;
    }
  } catch {
    return null;
  }
  return all;
}

export async function findDiscussionNumber(config: CommentsConfig, term: string, fetchImpl: Fetch): Promise<number | null> {
  const list = await listDiscussions(config.repo, fetchImpl);
  return list ? pickDiscussionNumber(list, config, term) : null;
}
