import { postKey } from "./articleState";

/**
 * Bulk unpublish = one normal unpublish request per selected article, sent one after the other. Each one is
 * checked by the server on its own (who may unpublish in that vertical, the article exists, no path tricks) and
 * still needs its own approval; nothing is merged here.
 *
 * Why not ONE request for many articles: the recently-unpublished list (and Restore) reads one article per
 * merge subject, open-request markers read `unpublish <slug>`, and CI / the approval rules classify a removal
 * as one article. Folding many into one request would change all of those, so requests stay one per article.
 */
export interface BulkPost {
  vertical: string;
  slug: string;
  title: string;
  canDelete: boolean;
}

export type UnpublishOutcome = "sent" | "refused";
export interface UnpublishResult {
  vertical: string;
  slug: string;
  title: string;
  outcome: UnpublishOutcome;
  message: string;
  pullNumber?: number;
}

export interface UnpublishResponse {
  ok: boolean;
  status: number;
  data: Record<string, any>;
}

/** Articles that can be ticked: the person may unpublish them and no unpublish request is open already. */
export function canSelectForUnpublish(post: BulkPost, openUnpublish: Set<string>): boolean {
  return post.canDelete && !openUnpublish.has(postKey(post.vertical, post.slug));
}

export async function runBulkUnpublish(
  posts: BulkPost[],
  send: (post: BulkPost) => Promise<UnpublishResponse>,
  onResult?: (r: UnpublishResult) => void
): Promise<UnpublishResult[]> {
  const out: UnpublishResult[] = [];
  for (const p of posts) {
    const base = { vertical: p.vertical, slug: p.slug, title: p.title };
    let r: UnpublishResult;
    try {
      const res = await send(p);
      r = res.ok
        ? { ...base, outcome: "sent", message: "Request sent", ...(typeof res.data.pullNumber === "number" ? { pullNumber: res.data.pullNumber } : {}) }
        : { ...base, outcome: "refused", message: String(res.data.error || "Couldn't send the request") };
    } catch (err) {
      r = { ...base, outcome: "refused", message: err instanceof Error ? err.message : "Couldn't send the request" };
    }
    out.push(r);
    onResult?.(r);
  }
  return out;
}

export function summarizeUnpublish(results: UnpublishResult[]): string {
  const sent = results.filter((r) => r.outcome === "sent").length;
  const refused = results.length - sent;
  if (!results.length) return "Nothing was sent";
  const parts = [];
  if (sent) parts.push(`${sent} unpublish ${sent === 1 ? "request" : "requests"} sent`);
  if (refused) parts.push(`${refused} refused`);
  return parts.join(", ");
}

/** Search the "Recently unpublished" list by title, address or vertical, and narrow it to one vertical. */
export function filterUnpublished<T extends { vertical: string; slug: string; title: string }>(list: T[], query: string, vertical: string): T[] {
  const q = query.trim().toLowerCase();
  return list.filter(
    (p) => (vertical === "all" || p.vertical === vertical) && (!q || p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q) || p.vertical.toLowerCase().includes(q))
  );
}
