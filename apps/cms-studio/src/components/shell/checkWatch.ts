/** Decisions for the "waiting for site checks" chip and its notifications (pure, so they can be tested). */
export type WatchKind = "article" | "track" | "section";
export interface WatchItem {
  key: string;
  pullNumber: number;
  kind: WatchKind;
  vertical: string;
  title: string;
  mine: boolean;
  ci: "ready" | "waiting" | "failed";
}

export const POLL_MS = 60_000;
/** Coming back to the tab re-reads at once, but not more often than this. */
export const MIN_REFETCH_MS = 15_000;

export const waitingItems = (items: WatchItem[]) => items.filter((i) => i.ci === "waiting");

export function chipText(n: number): string {
  return `${n} ${n === 1 ? "request" : "requests"} waiting for site checks`;
}

/** The checks endpoint says "sign in again": stop polling until the next focus (or sign-in). */
export function isSignedOutStatus(status: number): boolean {
  return status === 401;
}

/** Whether a timer tick may read: the tab is visible and the last read wasn't "signed out". */
export function shouldTick(visibility: string, signedOut: boolean): boolean {
  return shouldPoll(visibility) && !signedOut;
}

/** Poll only while the tab is visible. */
export function shouldPoll(visibility: string): boolean {
  return visibility === "visible";
}

/** Re-read on tab focus, unless the last read was very recent (or never happened). */
export function shouldRefetchOnFocus(lastAt: number | null, now: number): boolean {
  return lastAt === null || now - lastAt >= MIN_REFETCH_MS;
}

/** Where the chip leads: the screen of the waiting requests (articles first, then learning tracks, then sections). */
export function chipHref(items: WatchItem[]): string {
  const waiting = waitingItems(items);
  const articles = waiting.filter((i) => i.kind === "article");
  if (articles.length) return articles.some((i) => i.mine) ? "/admin/reviews?tab=mine" : "/admin/reviews?tab=needs";
  if (waiting.some((i) => i.kind === "track")) return "/admin/tracks";
  if (waiting.some((i) => i.kind === "section")) return "/admin/sections";
  return "/admin/reviews";
}

/** Where one request is handled. */
export function itemHref(i: WatchItem): string {
  if (i.kind === "track") return "/admin/tracks";
  if (i.kind === "section") return "/admin/sections";
  return `/admin/reviews?tab=${i.mine ? "mine" : "needs"}&pr=${i.pullNumber}`;
}

/**
 * Requests that were waiting on the previous read and are ready now. `previous` is null on the very first read
 * (nothing was known before, so nothing counts as newly ready).
 */
export function newlyReady(previous: Map<string, WatchItem["ci"]> | null, next: WatchItem[]): WatchItem[] {
  if (!previous) return [];
  return next.filter((i) => i.ci === "ready" && previous.get(i.key) === "waiting");
}

export function snapshot(items: WatchItem[]): Map<string, WatchItem["ci"]> {
  return new Map(items.map((i) => [i.key, i.ci]));
}

export function readyMessage(ready: WatchItem[]): string {
  if (ready.length === 1) return `“${ready[0].title}” passed the site checks and is ready to publish.`;
  return `${ready.length} requests passed the site checks and are ready to publish.`;
}
