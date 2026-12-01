"use client";

import { CircleCheck, ExternalLink, FolderGit2 } from "lucide-react";
import { verticalLabel } from "@/lib/verticals";
import { nextStepsText, type SubmissionResult } from "@/lib/postNextSteps";
import { fullDateTime, relativeTime } from "@/lib/friendly";
import Link from "next/link";
import { Button, Dialog, EmptyState, Skeleton, buttonClasses } from "@/components/ui";
import { NoDrafts } from "@/components/illustrations";

export interface RemoteDraftSummary {
  branch: string;
  slug: string;
  vertical: string;
  title: string;
  updatedAt: string;
}

export function SubmissionSuccessBody({ result }: { result: SubmissionResult }) {
  const next = nextStepsText(result);
  return (
    <div className="flex items-start gap-3">
      <CircleCheck className="mt-0.5 h-6 w-6 shrink-0 text-success" aria-hidden />
      <div className="space-y-3 text-sm leading-relaxed">
        <p>
          {next.waiting} Once approved it will appear at <span className="break-all font-semibold">{next.url}</span>.
        </p>
        <a href={result.prUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
          View on GitHub
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
    </div>
  );
}

export function SubmissionSuccessActions({ onClose }: { onClose: () => void }) {
  return (
    <>
      <Button variant="ghost" onClick={onClose}>
        Write another
      </Button>
      <Link href="/admin/reviews?tab=mine" className={buttonClasses({ variant: "primary" })}>
        See it in Reviews
      </Link>
    </>
  );
}

export function SubmissionSuccessDialog({ result, onClose }: { result: SubmissionResult | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(result)} onClose={onClose} title="Sent for review" footer={<SubmissionSuccessActions onClose={onClose} />}>
      {result ? <SubmissionSuccessBody result={result} /> : null}
    </Dialog>
  );
}

export function CloudDraftsDialog({
  open,
  login,
  drafts,
  loading,
  onLoad,
  onClose,
}: {
  open: boolean;
  login: string;
  drafts: RemoteDraftSummary[];
  loading: boolean;
  onLoad: (branch: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Saved drafts"
      description={
        <>
          Drafts you saved online. Open one to continue on this device.
        </>
      }
    >
      {loading ? (
        <div className="space-y-2" aria-busy>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : drafts.length === 0 ? (
        <EmptyState illustration={NoDrafts} title="No saved drafts yet" body="Use Save draft online (Ctrl+S) while writing to keep a copy you can open anywhere." />
      ) : (
        <ul className="space-y-2">
          {drafts.map((d) => (
            <li key={d.branch} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <FolderGit2 className="h-5 w-5 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{d.title}</div>
                <div className="truncate text-xs text-muted">
                  {d.vertical ? `${verticalLabel(d.vertical)} · ` : ""}Saved <time dateTime={d.updatedAt} title={fullDateTime(d.updatedAt)}>{relativeTime(d.updatedAt)}</time>
                </div>
              </div>
              <Button size="sm" onClick={() => onLoad(d.branch)}>
                Open
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
