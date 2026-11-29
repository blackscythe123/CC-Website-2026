// "Publish selected": publish several ready requests one after another through the normal publish route.
// Every request keeps all of its own checks (the server runs them again); this file only decides who is
// allowed in the batch, runs them in order and reports each result. Pure, tested in publishBatch.test.ts.

export interface BatchCandidate {
  pullNumber: number;
  headSha: string;
  ci: "ready" | "waiting" | "failed";
  check: { ok: boolean };
  createdAt?: string;
  /** Plain-language name shown in the results. */
  label: string;
}

export type BatchOutcome = "published" | "waiting" | "failed" | "skipped";
export interface BatchResult {
  pullNumber: number;
  label: string;
  outcome: BatchOutcome;
  message: string;
}

/** What one publish call answered (the shape of readApiJson). */
export interface PublishReply {
  ok: boolean;
  status: number;
  data: { error?: string; code?: string; message?: string };
}

/** A request can join a batch only when its site checks passed and it is a valid Studio request. */
export function canPublishRequest(r: Pick<BatchCandidate, "ci" | "check">): boolean {
  return r.ci === "ready" && r.check.ok;
}

/** Add or remove one request from the selection. A request that can not be published is never selected. */
export function toggleSelected(selected: number[], r: BatchCandidate, on: boolean): number[] {
  const without = selected.filter((n) => n !== r.pullNumber);
  return on && canPublishRequest(r) ? [...without, r.pullNumber] : without;
}

/** The selection with anything that is gone or no longer ready taken out (the list refreshes by itself). */
export function pruneSelection(selected: number[], requests: BatchCandidate[]): number[] {
  const ready = new Set(requests.filter(canPublishRequest).map((r) => r.pullNumber));
  return selected.filter((n) => ready.has(n));
}

/** Select every ready request, or clear the selection when all of them are already selected. */
export function toggleAll(selected: number[], requests: BatchCandidate[]): number[] {
  const ready = requests.filter(canPublishRequest).map((r) => r.pullNumber);
  return ready.length > 0 && ready.every((n) => selected.includes(n)) ? [] : ready;
}

/**
 * Publish the selected requests in order (oldest first). One failing request never stops the others, except
 * when the session ended (401): the rest are then skipped instead of being tried and failing the same way.
 * `onResult` is called after each one so the screen can hide published requests as it goes.
 */
export async function publishSelected(
  requests: BatchCandidate[],
  selected: number[],
  send: (r: BatchCandidate) => Promise<PublishReply>,
  onResult?: (result: BatchResult) => void
): Promise<BatchResult[]> {
  const chosen = requests
    .filter((r) => selected.includes(r.pullNumber))
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.pullNumber - b.pullNumber);
  const results: BatchResult[] = [];
  let signedOut = false;
  const finish = (r: BatchCandidate, outcome: BatchOutcome, message: string) => {
    const result = { pullNumber: r.pullNumber, label: r.label, outcome, message };
    results.push(result);
    onResult?.(result);
  };
  for (const r of chosen) {
    if (signedOut) {
      finish(r, "skipped", "Not tried: you were signed out.");
      continue;
    }
    if (!canPublishRequest(r)) {
      finish(r, "skipped", "Not ready to publish.");
      continue;
    }
    try {
      const reply = await send(r);
      if (reply.ok) finish(r, "published", reply.data.message || "Published.");
      else if (reply.status === 401) {
        signedOut = true;
        finish(r, "failed", reply.data.error || "You were signed out.");
      } else if (reply.status === 409 && reply.data.code === "ci-waiting") finish(r, "waiting", reply.data.error || "Waiting for the site checks. Try again shortly.");
      else finish(r, "failed", reply.data.error || "Couldn't publish this request.");
    } catch (err) {
      finish(r, "failed", err instanceof Error ? err.message : "Couldn't publish this request.");
    }
  }
  return results;
}

/** "2 published, 1 failed" for the heading of the results. */
export function summarizeBatch(results: BatchResult[]): string {
  const n = (o: BatchOutcome) => results.filter((r) => r.outcome === o).length;
  const parts = [
    n("published") ? `${n("published")} published` : "",
    n("waiting") ? `${n("waiting")} waiting for site checks` : "",
    n("failed") ? `${n("failed")} failed` : "",
    n("skipped") ? `${n("skipped")} not tried` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing was published";
}
