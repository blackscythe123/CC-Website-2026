import { fingerprint, unchangedSince } from "@/lib/hooks/useStudioState";

export interface ArticleFields {
  title: string;
  content: string;
  coverImage: string;
  summary: string;
  tags: string[];
  placement: unknown;
}

/** What "the same article" means for Submit / Sync: the fields a request or a cloud copy would carry. */
export function articleFingerprint(f: Partial<ArticleFields>): string {
  return fingerprint({
    title: f.title ?? "",
    content: f.content ?? "",
    coverImage: f.coverImage ?? "",
    summary: f.summary ?? "",
    tags: f.tags ?? [],
    placement: f.placement ?? null,
  });
}

/** An edit / revision with no change since it was loaded has nothing to send. */
export function nothingToSubmit(loadedFp: string | null, current: Partial<ArticleFields>, kind: "new" | "edit" | "revision"): boolean {
  if (kind === "new" || loadedFp === null) return false;
  return unchangedSince(loadedFp, articleFingerprint(current));
}

/** Sync is pointless while the cloud copy already has exactly this text. */
export function isSynced(syncedFp: string | null, current: Partial<ArticleFields>): boolean {
  return syncedFp !== null && syncedFp === articleFingerprint(current);
}

/**
 * After the server accepted the submission the request EXISTS. Clearing the editor afterwards must never turn
 * that into an error message (the author would submit again and get a duplicate).
 */
export async function completeSubmission<R>(result: R, steps: { onCreated: (r: R) => void; clearEditor: () => Promise<void> | void }): Promise<void> {
  steps.onCreated(result);
  try {
    await steps.clearEditor();
  } catch {
    // The request was created; a stale editor is harmless compared with a false "failed" message.
  }
}
