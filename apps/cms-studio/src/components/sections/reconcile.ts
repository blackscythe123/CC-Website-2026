import type { SectionRequest } from "./RequestsList";

/** Changes this screen made that GitHub's (eventually consistent) open-PR list may not show yet. */
export interface PendingRequestChanges {
  added: SectionRequest[];
  closed: number[];
}

/** GitHub lists a new request within seconds; a remembered one it still doesn't list after this was merged or closed elsewhere. */
export const REMEMBER_NEW_REQUEST_MS = 2 * 60 * 1000;

/**
 * GitHub's list, corrected by what we know we just did. GitHub's own copy wins once it appears.
 * With `now`, a remembered request GitHub has not listed within REMEMBER_NEW_REQUEST_MS is dropped.
 */
export function reconcileRequests(fetched: SectionRequest[], pending: PendingRequestChanges, now?: number): SectionRequest[] {
  const closed = new Set(pending.closed);
  const list = fetched.filter((r) => !closed.has(r.pullNumber));
  const fresh = (a: SectionRequest) => now === undefined || !(now - Date.parse(a.createdAt) > REMEMBER_NEW_REQUEST_MS);
  const missing = pending.added.filter((a) => !closed.has(a.pullNumber) && !list.some((r) => r.pullNumber === a.pullNumber) && fresh(a));
  return [...missing, ...list];
}
