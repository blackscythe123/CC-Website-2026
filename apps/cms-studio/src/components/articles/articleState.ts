export const postKey = (vertical: string, slug: string) => `${vertical}/${slug}`;
export const restoreKey = (vertical: string, title: string) => `${vertical}/${title.replace(/[\r\n]+/g, " ").trim().toLowerCase()}`;

export interface PendingRequests {
  /** `vertical/slug` of articles with an open unpublish request. */
  unpublish: Set<string>;
  /** `vertical/title` (lower case) of articles with an open restore request. */
  restore: Set<string>;
}

/**
 * Open unpublish / restore requests, read from the titles of the open requests the Studio already lists
 * (`chore(<vertical>): unpublish <slug>` and `feat(<vertical>): restore <title>`). Merged with what was just
 * sent from this screen, because GitHub's reads lag a few seconds behind.
 */
export function pendingRequests(openRequests: { title: string }[], sentHere?: PendingRequests): PendingRequests {
  const unpublish = new Set(sentHere?.unpublish);
  const restore = new Set(sentHere?.restore);
  for (const r of openRequests) {
    const u = /^chore\(([a-z0-9-]+)\): unpublish ([a-z0-9-]+)$/.exec(r.title);
    if (u) unpublish.add(postKey(u[1], u[2]));
    const s = /^feat\(([a-z0-9-]+)\): restore (.+)$/.exec(r.title);
    if (s) restore.add(restoreKey(s[1], s[2]));
  }
  return { unpublish, restore };
}

/** The text shown on an article that already has a request open. */
/** Where a pending unpublish/restore request is found and published: the requester's own list in Reviews. */
export function pendingHref() {
  return "/admin/reviews?tab=mine";
}

export function pendingLabel(kind: "unpublish" | "restore") {
  return kind === "unpublish" ? "Unpublish requested" : "Restore requested";
}

/** What the "request sent" toast says: plain words, no raw address. */
export function requestSentMessage(kind: "unpublish" | "restore", title: string, number?: number) {
  const what = kind === "unpublish" ? "Unpublish" : "Restore";
  return `${what} request${number ? ` #${number}` : ""} sent for “${title}”.${kind === "restore" ? " It goes live once approved." : " It stays live until the request is approved."}`;
}
