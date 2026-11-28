import type { SectionRequest } from "./RequestsList";

/** Changes this screen made that GitHub's (eventually consistent) open-PR list may not show yet. */
export interface PendingRequestChanges {
  added: SectionRequest[];
  closed: number[];
}

/** GitHub's list, corrected by what we know we just did. GitHub's own copy wins once it appears. */
export function reconcileRequests(fetched: SectionRequest[], pending: PendingRequestChanges): SectionRequest[] {
  const closed = new Set(pending.closed);
  const list = fetched.filter((r) => !closed.has(r.pullNumber));
  const missing = pending.added.filter((a) => !closed.has(a.pullNumber) && !list.some((r) => r.pullNumber === a.pullNumber));
  return [...missing, ...list];
}
