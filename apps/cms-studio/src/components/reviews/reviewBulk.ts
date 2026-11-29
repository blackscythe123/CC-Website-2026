import type { ReviewPr } from "@/lib/hooks/useReviewQueue";

/**
 * Bulk review = the normal single review, once per request, one after the other. Nothing is skipped or
 * loosened: every request is sent with its own expectedHeadSha and the server applies quorum, self-review,
 * stale-version and site-check rules to each one.
 */
export type BulkAction = "approve" | "reject";
export type BulkOutcome = "published" | "recorded" | "changes_sent" | "refused";

export interface BulkResult {
  number: number;
  title: string;
  outcome: BulkOutcome;
  message: string;
}

export interface BulkResponse {
  ok: boolean;
  status: number;
  data: Record<string, any>;
}

/** Requests the viewer may put in a bulk action: ones they can review, did not write, and (for approve) haven't approved yet. */
export function bulkEligible(pr: ReviewPr, login: string, canReview: boolean, action: BulkAction = "approve"): boolean {
  if (!canReview || pr.author.toLowerCase() === login.toLowerCase()) return false;
  if (!pr.headSha) return false;
  if (action === "approve" && pr.approvers.some((a) => a.toLowerCase() === login.toLowerCase())) return false;
  return true;
}

export function outcomeFor(action: BulkAction, res: BulkResponse): { outcome: BulkOutcome; message: string } {
  if (!res.ok) {
    const stale = res.status === 409 && res.data.code === "stale";
    return {
      outcome: "refused",
      message: stale ? "This request changed since the list loaded. Open it and review the latest version." : String(res.data.error || "Couldn't process this request"),
    };
  }
  if (action === "reject") return { outcome: "changes_sent", message: "Changes requested" };
  if (res.data.merged === true) return { outcome: "published", message: "Approved and published" };
  return { outcome: "recorded", message: "Approval recorded, waiting for a second deputy or a head" };
}

/** Send the requests one at a time (back to back); a failure on one never stops or alters the others. */
export async function runBulkReview(
  prs: ReviewPr[],
  action: BulkAction,
  send: (pr: ReviewPr) => Promise<BulkResponse>,
  onResult?: (r: BulkResult) => void
): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  for (const pr of prs) {
    let r: BulkResult;
    try {
      r = { number: pr.number, title: pr.title, ...outcomeFor(action, await send(pr)) };
    } catch (err) {
      r = { number: pr.number, title: pr.title, outcome: "refused", message: err instanceof Error ? err.message : "Couldn't process this request" };
    }
    results.push(r);
    onResult?.(r);
  }
  return results;
}

export function summarizeBulk(results: BulkResult[]): string {
  const count = (o: BulkOutcome) => results.filter((r) => r.outcome === o).length;
  const parts: [number, string][] = [
    [count("published"), "published"],
    [count("recorded"), "approval recorded"],
    [count("changes_sent"), "changes requested"],
    [count("refused"), "refused"],
  ];
  const text = parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
  return text.length ? text.join(", ") : "Nothing was sent";
}
