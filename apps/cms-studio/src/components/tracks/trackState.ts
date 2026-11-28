// Pure helpers for the Tracks screen (no React, no "use client", so the route can use them too).
// Each one guards a UX rule from the owner's 2026-11-29 consistency pass; see trackState.test.ts.
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";

/** A stable string for comparing two tracks: key order and surrounding spaces don't matter. */
export function trackFingerprint(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v as object)
              .sort()
              .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
              .map((k) => [k, sort((v as Record<string, unknown>)[k])])
          )
        : typeof v === "string"
          ? v.trim()
          : v;
  return JSON.stringify(sort(value));
}

export function sameTrack(a: unknown, b: unknown): boolean {
  return trackFingerprint(a) === trackFingerprint(b);
}

/** Requests this screen opened or closed that GitHub's (lagging) open list may not show yet. */
export interface PendingTrackRequests {
  added: ReviewPr[];
  closed: number[];
}

/** GitHub's list corrected by what we just did. GitHub's own copy wins once it appears. */
export function reconcileTrackRequests(fetched: ReviewPr[], pending: PendingTrackRequests): ReviewPr[] {
  const closed = new Set(pending.closed);
  const list = fetched.filter((r) => !closed.has(r.number));
  const missing = pending.added.filter((a) => !closed.has(a.number) && !list.some((r) => r.number === a.number));
  return [...missing, ...list];
}

/** The request card to show right after a successful save, before GitHub lists it. */
export function newTrackRequest(p: { pullNumber: number; prUrl: string; branch: string; vertical: string; title: string; author: string }): ReviewPr {
  return {
    number: p.pullNumber,
    title: p.title,
    author: p.author,
    authorAvatar: "",
    vertical: p.vertical,
    createdAt: new Date().toISOString(),
    htmlUrl: p.prUrl,
    body: "",
    branch: p.branch,
    headSha: "",
    kind: "track",
    approvers: [],
    changesRequested: false,
    latestFeedback: "",
    reviews: [],
  };
}

/** What the address says is open: ?edit=new, ?edit=<slug>, or nothing. */
export type EditParam = { kind: "none" } | { kind: "new" } | { kind: "slug"; slug: string };
export function parseEditParam(value: string | null): EditParam {
  if (!value) return { kind: "none" };
  if (value === "new") return { kind: "new" };
  return /^[a-z0-9][a-z0-9-]{0,59}$/.test(value) ? { kind: "slug", slug: value } : { kind: "none" };
}

/** The vertical to show: the one in the address if the user manages it, else the first one they manage. */
export function verticalFromSearch(search: string, allowed: string[]): string {
  const wanted = new URLSearchParams(search).get("vertical") || "";
  return allowed.includes(wanted) ? wanted : allowed[0] ?? "";
}

/** Submit/Update is pointless when the track is the same as what was loaded. */
export function nothingChanged(loaded: unknown, current: unknown): boolean {
  return sameTrack(loaded, current);
}

/** Removing a topic/subtopic needs a confirm whenever it holds anything (a name, text, resources or placed blogs). */
export function removalNeedsConfirm(section: { title: string; description: string; items: unknown[]; subtopics?: { title: string; description: string; items: unknown[] }[] }, placed: number): boolean {
  if (placed > 0) return true;
  const hasContent = (s: { title: string; description: string; items: unknown[] }) => Boolean(s.title.trim() || s.description.trim() || s.items.length);
  return hasContent(section) || Boolean(section.subtopics?.some(hasContent));
}

/**
 * Run the submit and clear the on-device draft only if it worked. (It used to be cleared first, so a failed
 * submit lost the author's work.) Returns whether the submit succeeded.
 */
export async function clearDraftAfterSuccess(submit: () => Promise<boolean>, clear: () => Promise<void> | void): Promise<boolean> {
  const ok = await submit();
  if (ok) await Promise.resolve(clear()).catch(() => {});
  return ok;
}

/** Plain words for the toast after a save. Never says "PR" or "pull request". */
export function savedMessage(revised: boolean): string {
  return revised
    ? "Request updated. It's back in review."
    : "Saved as a request. It's listed under “Waiting for review”; publish it from there or from Reviews.";
}

/** The exact request in Reviews. */
export function reviewsLink(pullNumber: number): string {
  return `/admin/reviews?pr=${pullNumber}`;
}

/** A single-level undo for removed list entries. */
export interface RemovedItem<T> {
  label: string;
  restore: (items: T[]) => T[];
}
export function removeAt<T>(items: T[], index: number): { items: T[]; undo: RemovedItem<T> } {
  const removed = items[index];
  return {
    items: items.filter((_, i) => i !== index),
    undo: {
      label: "resource",
      restore: (current) => {
        const at = Math.min(index, current.length);
        return [...current.slice(0, at), removed, ...current.slice(at)];
      },
    },
  };
}
