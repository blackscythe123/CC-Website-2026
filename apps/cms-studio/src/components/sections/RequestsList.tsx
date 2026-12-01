"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, RefreshCw, Send, Undo2 } from "lucide-react";
import { SECTION_TYPES } from "@coding-club/content-schema/sections";
import { Badge, Button, buttonClasses, Card, ConfirmDialog } from "@/components/ui";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { fullDateTime, humanizeSlug, relativeTime } from "@/lib/friendly";
import { CLUB_TEAMS } from "@coding-club/content-schema/sections";
import { scopeName, teamName } from "./sectionForms";
import { PUBLISHED_NOTICE, REQUESTS_AUTO_REFRESH_MS, shouldAutoRefresh } from "./sectionsState";
import { canPublishRequest, pruneSelection, publishSelected, summarizeBatch, toggleAll, toggleSelected, type BatchCandidate, type BatchResult } from "./publishBatch";

export interface SectionRequest {
  pullNumber: number;
  title: string;
  author: string;
  branch: string;
  headSha: string;
  url: string;
  createdAt: string;
  ci: "ready" | "waiting" | "failed";
  ciMessage: string | null;
  check:
    | { ok: true; kind: "config"; scope: string; status?: string }
    | {
        ok: true;
        kind: "content";
        scope: string;
        type: keyof typeof SECTION_TYPES;
        slug?: string;
        team?: string;
        status?: string;
        /** Every changed item: one for a single change, several for a request that holds many. */
        items?: { path: string; status?: string; slug?: string; team?: string }[];
      }
    | { ok: false; error: string };
}

/** A plain-language title ("Add event “hack-night” in AI / ML") instead of the raw request title. */
export function requestLabel(r: SectionRequest): string {
  const c = r.check;
  if (!c.ok) return r.title;
  const verb = c.status === "removed" ? "Remove" : c.status === "added" ? "Add" : "Update";
  if (c.kind === "config") return `Change which sections are shown in ${scopeName(c.scope)}`;
  const label = SECTION_TYPES[c.type]?.label ?? c.type;
  if (c.items && c.items.length > 1) {
    const n = (st: string) => c.items!.filter((i) => i.status === st).length;
    const parts = ([[n("added"), "added"], [n("modified"), "edited"], [n("removed"), "removed"]] as const).filter(([k]) => k > 0).map(([k, w]) => `${k} ${w}`);
    return `Update ${c.items.length} ${label.toLowerCase()} in ${scopeName(c.scope)}${parts.length ? ` (${parts.join(", ")})` : ""}`;
  }
  return c.slug ? `${verb} ${label.toLowerCase()} “${humanizeSlug(c.slug)}” in ${scopeName(c.scope)}` : `Update ${label.toLowerCase()} in ${scopeName(c.scope)}`;
}

/** Most items listed under a request before "+N more". */
export const REQUEST_ITEMS_SHOWN = 8;

/**
 * What a request with several items changes, so the publisher sees what they publish: one short line per
 * item ("Add asha · PR", "Remove hack-night"), at most 8 and then "+N more". Empty for a single change.
 */
export function requestItemLines(r: SectionRequest, teamLabel: (team: string) => string = (t) => t): string[] {
  const c = r.check;
  if (!c.ok || c.kind !== "content" || !c.items || c.items.length < 2) return [];
  const lines = c.items.map((i) => {
    const verb = i.status === "removed" ? "Remove" : i.status === "added" ? "Add" : "Edit";
    const name = humanizeSlug(i.slug ?? i.path.split("/").pop() ?? i.path);
    return `${verb} ${name}${i.team ? ` · ${teamLabel(i.team)}` : ""}`;
  });
  return lines.length > REQUEST_ITEMS_SHOWN ? [...lines.slice(0, REQUEST_ITEMS_SHOWN), `+${lines.length - REQUEST_ITEMS_SHOWN} more`] : lines;
}

const teamLabel = (t: string) => (CLUB_TEAMS.includes(t) ? teamName(t) : scopeName(t));

export const WAITING = "Waiting for site checks (about 2 minutes). Try Publish again shortly.";

export default function RequestsList({
  requests,
  highlight,
  onChanged,
  onRefresh,
  refreshing,
  disabled = false,
  title = "Requests waiting to be published",
}: {
  requests: SectionRequest[];
  highlight: number | null;
  /** A request was published or withdrawn (its number), so it can be hidden before GitHub's list catches up. */
  onChanged: (closedPull: number, how: "published" | "withdrawn") => void;
  onRefresh: () => void;
  refreshing: boolean;
  /** Another save is in flight: don't start a publish or withdrawal at the same time. */
  disabled?: boolean;
  /** Heading above the list (Reviews calls it "Sections changes"). */
  title?: string;
}) {
  const toast = useToast();
  const [publishing, setPublishing] = useState<number | null>(null);
  const [withdrawing, setWithdrawing] = useState<SectionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<Record<number, boolean>>({});
  const [selected, setSelected] = useState<number[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);

  // While any request waits for the site checks, look again every ~20 seconds; stop when none is waiting.
  const refreshNow = useRef(onRefresh);
  refreshNow.current = onRefresh;
  const keepWatching = shouldAutoRefresh(requests);
  useEffect(() => {
    if (!keepWatching) return;
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") refreshNow.current();
    }, REQUESTS_AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [keepWatching]);

  const publish = async (r: SectionRequest) => {
    setPublishing(r.pullNumber);
    try {
      const { ok, status, data } = await readApiJson(
        await fetch("/api/sections/publish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pullNumber: r.pullNumber, expectedHeadSha: r.headSha }),
        })
      );
      if (ok) {
        toast.success(PUBLISHED_NOTICE);
        setWaiting((w) => ({ ...w, [r.pullNumber]: false }));
        onChanged(r.pullNumber, "published");
      } else if (status === 409 && data.code === "closed") {
        // Merged or closed somewhere else (for example on GitHub): it is not waiting any more, so drop the card.
        toast.info(data.error || "This request is already closed.");
        onChanged(r.pullNumber, "published");
      } else if (status === 409 && data.code === "ci-waiting") {
        setWaiting((w) => ({ ...w, [r.pullNumber]: true }));
        toast.info(WAITING);
      } else {
        toast.error(data.error || "Couldn't publish this request");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't publish this request");
    } finally {
      setPublishing(null);
    }
  };

  const withdraw = async () => {
    if (!withdrawing) return;
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections/withdraw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pullNumber: withdrawing.pullNumber }),
        })
      );
      if (!ok && data.code === "closed") {
        // Already merged or closed somewhere else: nothing to withdraw, so drop the card from the list.
        toast.info(data.error || "This request is already closed.");
        const gone = withdrawing.pullNumber;
        setWithdrawing(null);
        onChanged(gone, "withdrawn");
        return;
      }
      if (!ok) throw new Error(data.error || "Couldn't withdraw this request");
      toast.success(data.message || "Request withdrawn.");
      const closed = withdrawing.pullNumber;
      setWithdrawing(null);
      onChanged(closed, "withdrawn");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't withdraw this request");
    } finally {
      setBusy(false);
    }
  };

  const sorted = [...requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const candidates: BatchCandidate[] = requests.map((r) => ({
    pullNumber: r.pullNumber,
    headSha: r.headSha,
    ci: r.ci,
    check: { ok: r.check.ok },
    createdAt: r.createdAt,
    label: requestLabel(r),
  }));
  const readyCount = candidates.filter(canPublishRequest).length;
  const chosen = pruneSelection(selected, candidates);

  const publishChosen = async () => {
    if (!chosen.length || batchRunning) return;
    setBatchRunning(true);
    setBatchResults([]);
    const seen: BatchResult[] = [];
    try {
      await publishSelected(
        candidates,
        chosen,
        async (c) => readApiJson(await fetch("/api/sections/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pullNumber: c.pullNumber, expectedHeadSha: c.headSha }) })),
        (res) => {
          seen.push(res);
          setBatchResults([...seen]);
          setSelected((cur) => cur.filter((n) => n !== res.pullNumber));
          if (res.outcome === "published") onChanged(res.pullNumber, "published");
        }
      );
    } finally {
      setBatchRunning(false);
    }
  };

  return (
    <section className="mt-6 space-y-2" aria-labelledby="section-requests">
      <div className="flex items-center justify-between gap-2">
        <h2 id="section-requests" className="text-[13px] font-bold uppercase tracking-wide text-muted">
          {title}
        </h2>
        <Button size="sm" icon={RefreshCw} loading={refreshing} onClick={onRefresh}>
          Refresh
        </Button>
      </div>
      {readyCount > 1 || chosen.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" className="h-4 w-4" checked={readyCount > 0 && chosen.length === readyCount} disabled={disabled || batchRunning || readyCount === 0} onChange={() => setSelected(toggleAll(chosen, candidates))} />
            Select all ready
          </label>
          <span className="flex-1 text-[13px] text-muted">{chosen.length ? `${chosen.length} selected. Each one is checked again as it is published.` : `${readyCount} ready to publish.`}</span>
          <Button size="sm" variant="primary" icon={Send} loading={batchRunning} disabled={disabled || chosen.length === 0} onClick={() => void publishChosen()}>
            Publish selected{chosen.length ? ` (${chosen.length})` : ""}
          </Button>
        </div>
      ) : null}
      {batchResults ? (
        <div className="space-y-1 rounded-lg border border-border px-3 py-2 text-[13px]" role="status" aria-live="polite">
          <p className="font-semibold">{batchRunning ? "Publishing one after another..." : summarizeBatch(batchResults)}</p>
          <ul className="space-y-0.5">
            {batchResults.map((res) => (
              <li key={res.pullNumber} className={res.outcome === "published" ? "" : res.outcome === "failed" ? "text-danger" : "text-warning"}>
                {res.outcome === "published" ? "Published" : res.outcome === "failed" ? "Failed" : res.outcome === "waiting" ? "Waiting" : "Not tried"}: {res.label}
                {res.outcome === "published" ? "" : `. ${res.message}`}
              </li>
            ))}
          </ul>
          {!batchRunning ? (
            <Button size="sm" variant="ghost" onClick={() => setBatchResults(null)}>
              Dismiss
            </Button>
          ) : null}
        </div>
      ) : null}
      {sorted.length === 0 ? <p className="text-sm text-muted">Nothing is waiting. Changes you save show up here until they are published.</p> : null}
      {sorted.map((r) => (
        <Card key={r.pullNumber} className={`space-y-2 ${highlight === r.pullNumber ? "ring-2 ring-accent" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4"
              aria-label={`Select “${requestLabel(r)}” to publish`}
              checked={chosen.includes(r.pullNumber)}
              disabled={disabled || batchRunning || !canPublishRequest(r)}
              title={canPublishRequest(r) ? undefined : "Only requests that are ready can be selected."}
              onChange={(e) => setSelected((cur) => toggleSelected(cur, candidates.find((c) => c.pullNumber === r.pullNumber)!, e.target.checked))}
            />
            <p className="min-w-0 flex-1 font-semibold">{requestLabel(r)}</p>
            {highlight === r.pullNumber ? <Badge tone="accent">New</Badge> : null}
            {r.ci === "ready" ? <Badge tone="success">Ready to publish</Badge> : r.ci === "failed" ? <Badge tone="danger">Site checks failed</Badge> : <Badge tone="warning">Waiting for site checks</Badge>}
          </div>
          {requestItemLines(r, teamLabel).length ? (
            <ul className="list-disc space-y-0.5 pl-5 text-[13px]" aria-label="Items in this request">
              {requestItemLines(r, teamLabel).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-[13px] text-muted">
            By @{r.author} · <time dateTime={r.createdAt} title={fullDateTime(r.createdAt)}>{relativeTime(r.createdAt)}</time>
          </p>
          {highlight === r.pullNumber ? (
            <p className="text-[13px] text-muted">Saved as a request. It can be published once the site checks pass (about 2 minutes).</p>
          ) : null}
          {waiting[r.pullNumber] ? <p className="text-[13px] text-warning">{WAITING}</p> : null}
          {!r.check.ok ? <p className="text-[13px] text-danger">{r.check.error}</p> : null}
          {r.ci !== "ready" && r.ciMessage && !waiting[r.pullNumber] ? <p className={`text-[13px] ${r.ci === "failed" ? "text-danger" : "text-muted"}`}>{r.ciMessage}</p> : null}
          {r.ci === "waiting" && !waiting[r.pullNumber] ? <p className="text-[13px] text-muted">Publish turns on when the site checks pass. This list refreshes by itself.</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" icon={Send} loading={publishing === r.pullNumber} disabled={disabled || batchRunning || !r.check.ok || r.ci !== "ready"} onClick={() => void publish(r)}>
              Publish
            </Button>
            <Button size="sm" variant="ghost" icon={Undo2} disabled={disabled} onClick={() => setWithdrawing(r)}>
              Withdraw
            </Button>
            <a href={r.url} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "ghost" })}>
              View on GitHub <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </div>
        </Card>
      ))}

      <ConfirmDialog
        open={withdrawing !== null}
        title="Withdraw this request?"
        confirmLabel="Withdraw"
        loading={busy}
        onCancel={() => setWithdrawing(null)}
        onConfirm={withdraw}
        message={<p>“{withdrawing ? requestLabel(withdrawing) : ""}” is closed without changing the website.</p>}
      />
    </section>
  );
}
