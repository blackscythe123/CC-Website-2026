import type { ReviewPr } from "@/lib/hooks/useReviewQueue";

export type ReviewTab = "needs" | "changes" | "mine";
export const REVIEW_TABS: readonly ReviewTab[] = ["needs", "changes", "mine"];

/**
 * The tab to show. People who can't review only have "mine"; this is derived (never stored) so it can't
 * stick after the role information finishes loading and they turn out to be reviewers.
 */
export function effectiveTab(requested: string, isReviewer: boolean): ReviewTab {
  if (!isReviewer) return "mine";
  return (REVIEW_TABS as readonly string[]).includes(requested) ? (requested as ReviewTab) : "needs";
}

/** The reviewer's approval, shown at once. A request that reached its quorum is merged and leaves the queue. */
export function afterApproval(prs: ReviewPr[], number: number, login: string, merged: boolean): ReviewPr[] {
  if (merged) return prs.filter((p) => p.number !== number);
  return prs.map((p) =>
    p.number === number && !p.approvers.some((a) => a.toLowerCase() === login.toLowerCase()) ? { ...p, approvers: [...p.approvers, login] } : p
  );
}

/** A withdrawn (closed) request leaves the queue at once. */
export function afterWithdraw(prs: ReviewPr[], number: number): ReviewPr[] {
  return prs.filter((p) => p.number !== number);
}

/** Changes requested: the request moves to "Changes requested" with the reviewer's words. */
export function afterChangesRequested(prs: ReviewPr[], number: number, reason: string): ReviewPr[] {
  return prs.map((p) => (p.number === number ? { ...p, changesRequested: true, latestFeedback: reason, approvers: [] } : p));
}

/** GitHub's reads lag a few seconds behind a write: re-read quietly after this long. */
export const QUIET_REFRESH_MS = 3500;
