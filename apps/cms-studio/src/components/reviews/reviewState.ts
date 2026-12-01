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

/** Previews opened in this session, per request and exact version. A new commit needs a new look. */
const seenKey = (number: number, sha: string) => `${number}:${sha}`;
export function markPreviewSeen(seen: Set<string>, number: number, sha: string): Set<string> {
  return new Set(seen).add(seenKey(number, sha));
}
export function hasSeenPreview(seen: Set<string>, number: number, sha: string): boolean {
  return Boolean(sha) && seen.has(seenKey(number, sha));
}
/** Why Approve is off on the card (shown as text, not only a tooltip), or null when it may be used. */
export function approveBlockedReason(seen: Set<string>, number: number, sha: string): string | null {
  return hasSeenPreview(seen, number, sha) ? null : "Open the preview first";
}
