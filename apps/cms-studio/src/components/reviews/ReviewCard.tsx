"use client";

import Link from "next/link";
import { Check, CircleAlert, ExternalLink, Eye, GitPullRequestArrow, MessageSquare, ShieldCheck, Undo2 } from "lucide-react";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { verticalLabel } from "@/lib/verticals";
import { friendlyRequestTitle, fullDateTime } from "@/lib/friendly";
import { Badge, Button, PersonName, VerticalIcon, buttonClasses } from "@/components/ui";
import type { ApproveOutcome } from "./approveOutcome";
import type { ChangeKind } from "./changeKind";

export function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

export interface ReviewCardProps {
  pr: ReviewPr;
  progress: { text: string; tone: "success" | "neutral"; title?: string };
  isMine: boolean;
  canReview: boolean;
  hasApproved: boolean;
  approving: boolean;
  previewing: boolean;
  onPreview: () => void;
  onApprove: () => void;
  onRequestChanges: () => void;
  /** What Approve will do (publish now or record a vote). */
  outcome?: ApproveOutcome;
  /** Why Approve is off (the preview of this exact version was not opened yet). Shown as text. */
  blockedReason?: string | null;
  /** What kind of change this request is, when known. */
  change?: ChangeKind | null;
  /** Close this request without publishing (author or Superadmin). */
  onWithdraw?: () => void;
  /** Bulk selection: when given, a checkbox is shown on the card. */
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
}

/** Which actions the card shows directly (phones and larger screens alike). Publishing your own work stays in the preview. */
export function cardActions(o: { isMine: boolean; canReview: boolean }): "publish" | "review" | "none" {
  if (o.isMine && o.canReview) return "publish";
  return o.canReview ? "review" : "none";
}

export default function ReviewCard({ pr, progress, isMine, canReview, hasApproved, approving, previewing, onPreview, onApprove, onRequestChanges, outcome, blockedReason = null, change = null, onWithdraw, selection }: ReviewCardProps) {
  // Superadmins and the vertical's Head may publish their own requests directly.
  const actions = cardActions({ isMine, canReview });
  const selfPublish = actions === "publish";
  const badge = selfPublish ? { text: "you can publish", tone: "success" as const, title: "Superadmins and the vertical's head can publish their own work" } : progress;
  const approveLabel = hasApproved ? "Approved" : outcome?.label ?? "Approve";
  const approveDisabled = hasApproved || Boolean(blockedReason) || outcome?.allowed === false;
  const approveNote = hasApproved ? null : blockedReason ?? outcome?.detail ?? null;
  const note = approveNote ? (
    <p data-testid="approve-note" className={`text-[13px] ${blockedReason ? "font-semibold text-warning" : "text-muted"}`}>
      {approveNote}
    </p>
  ) : null;
  return (
    <article className="rounded-xl border border-border bg-bg p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        {selection ? (
          <input
            type="checkbox"
            checked={selection.checked}
            onChange={(e) => selection.onChange(e.target.checked)}
            aria-label={`Select request #${pr.number}`}
            className="h-4 w-4 shrink-0 accent-[var(--color-primary,currentColor)]"
          />
        ) : null}
        <Badge tone="info">
          <VerticalIcon slug={pr.vertical} className="h-3 w-3" />
          {verticalLabel(pr.vertical)}
        </Badge>
        {change ? <Badge tone={change.tone}>{change.label}</Badge> : null}
        {pr.changesRequested ? (
          <Badge tone="warning" icon={CircleAlert}>
            Changes requested
          </Badge>
        ) : null}
        <span className="inline-flex min-w-0 items-center gap-1 truncate text-[13px] text-muted">
          <PersonName login={pr.author} size={18} /> · <time dateTime={pr.createdAt} title={fullDateTime(pr.createdAt)}>{timeAgo(pr.createdAt)}</time>
        </span>
        <span className="flex-1" />
        <Badge tone={badge.tone} icon={badge.tone === "success" ? Check : undefined} title={badge.title}>
          {badge.text}
        </Badge>
      </div>

      {/* On phones the title opens the preview; Approve and Request changes are on the card itself */}
      <h3 className="mt-2.5 text-base font-bold leading-snug tracking-tight sm:text-[17px]">
        <button type="button" onClick={onPreview} title={pr.title} className="text-left hover:underline sm:pointer-events-none sm:no-underline">
          {friendlyRequestTitle(pr.title)}
        </button>
      </h3>

      {pr.changesRequested && pr.latestFeedback ? (
        <div className="mt-3 flex gap-2 rounded-lg bg-warning-bg px-3 py-2.5 text-sm text-warning">
          <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="min-w-0 whitespace-pre-wrap leading-relaxed">{pr.latestFeedback}</p>
        </div>
      ) : null}

      {pr.approvers.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
          <span>Approved by</span>
          {pr.approvers.map((a) => (
            <span key={a} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2 text-xs font-medium text-text">
              <PersonName login={a} size={18} />
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:hidden">
        <Button size="sm" block icon={Eye} loading={previewing} onClick={onPreview}>
          {canReview ? "Open review" : "Open"}
        </Button>
        {isMine && pr.changesRequested ? (
          <Link href={pr.kind === "track" ? `/admin/tracks?revise=${pr.number}` : `/admin?revise=${pr.number}`} className={buttonClasses({ size: "sm", variant: "primary", block: true })}>
            <GitPullRequestArrow className="h-4 w-4" aria-hidden />
            Load &amp; revise
          </Link>
        ) : null}
        {actions === "review" ? (
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" onClick={onRequestChanges}>
              Request changes
            </Button>
            <Button size="sm" variant="primary" icon={ShieldCheck} loading={approving} disabled={approveDisabled} onClick={onApprove}>
              {approveLabel}
            </Button>
          </div>
        ) : null}
        {actions === "review" ? note : null}
        {onWithdraw ? (
          <Button size="sm" variant="ghost" block icon={Undo2} onClick={onWithdraw}>
            Withdraw
          </Button>
        ) : null}
      </div>

      <div className="mt-4 hidden flex-wrap items-center justify-between gap-2 sm:flex">
        <div className="flex gap-2">
          <Button size="sm" icon={Eye} loading={previewing} onClick={onPreview}>
            Preview
          </Button>
          <a href={pr.htmlUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "ghost" })}>
            GitHub
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
        <div className="ml-auto flex gap-2">
          {onWithdraw ? (
            <Button size="sm" variant="ghost" icon={Undo2} onClick={onWithdraw}>
              Withdraw
            </Button>
          ) : null}
          {isMine && pr.changesRequested ? (
            <Link href={pr.kind === "track" ? `/admin/tracks?revise=${pr.number}` : `/admin?revise=${pr.number}`} className={buttonClasses({ size: "sm", variant: "primary" })}>
              <GitPullRequestArrow className="h-4 w-4" aria-hidden />
              Load &amp; revise
            </Link>
          ) : null}
          {selfPublish ? (
            // Publishing your own request happens from the preview, pinned to the version you looked at.
            <Button size="sm" variant="primary" icon={ShieldCheck} loading={previewing} onClick={onPreview}>
              Review &amp; publish
            </Button>
          ) : canReview ? (
            <>
              <Button size="sm" onClick={onRequestChanges}>
                Request changes
              </Button>
              <Button size="sm" variant="primary" icon={ShieldCheck} loading={approving} disabled={approveDisabled} onClick={onApprove}>
                {hasApproved ? "Approved by you" : approveLabel}
              </Button>
            </>
          ) : null}
        </div>
        {actions === "review" ? <div className="ml-auto w-full text-right">{note}</div> : null}
      </div>
    </article>
  );
}
