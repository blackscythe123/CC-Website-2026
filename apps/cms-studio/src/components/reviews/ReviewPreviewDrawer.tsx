"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ExternalLink, GitPullRequestArrow, ShieldCheck, Undo2 } from "lucide-react";
import { renderArticlePreview } from "@/lib/renderPreview";
import { requestImageSrc, withRequestImages } from "@/lib/imagePreview";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { Button, Drawer, buttonClasses } from "@/components/ui";
import ArticlePreview from "@/components/editor/ArticlePreview";
import type { ApproveOutcome } from "./approveOutcome";
import type { ChangeKind } from "./changeKind";
import TrackView from "@coding-club/content-render/track-view";
import type { Track } from "@coding-club/content-schema/tracks";

export interface PreviewArticle {
  title: string;
  markdownBody: string;
  coverImage?: string;
  author: string;
  vertical: string;
  summary?: string;
  tags?: string[];
  pullNumber: number;
  /** Head commit shown in this preview; sent back as expectedHeadSha when reviewing. */
  headSha?: string;
  /** "DSA Sheet › Arrays › Two pointers" when the blog is placed in a learning track. */
  placementLabel?: string | null;
  /** Present for learning-track proposals. */
  kind?: "publish" | "unpublish" | "track";
  track?: Track | null;
  trackErrors?: string[];
  slug?: string;
  /** The article or track already exists on main (an edit, a removal or a track deletion). */
  isEdit?: boolean;
  /** Author of the live version when this edits it. */
  baseAuthorUsername?: string;
  /** A request to delete the whole track. */
  deleting?: boolean;
}

export default function ReviewPreviewDrawer({
  article,
  pr,
  canReview,
  isMine,
  hasApproved,
  stale = false,
  approving,
  onClose,
  onWithdraw,
  onApprove,
  onRequestChanges,
  outcome,
  change = null,
  onLoadLatest,
}: {
  article: PreviewArticle | null;
  pr: ReviewPr | undefined;
  canReview: boolean;
  isMine: boolean;
  hasApproved: boolean;
  /** The request got new commits after this preview was opened. */
  stale?: boolean;
  approving: boolean;
  onClose: () => void;
  /** Close this request without publishing (author, vertical head or Superadmin). */
  onWithdraw?: () => void;
  onApprove: () => void;
  onRequestChanges: () => void;
  /** What Approve will do (publish now or record a vote). */
  outcome?: ApproveOutcome;
  /** What kind of change this request is. */
  change?: ChangeKind | null;
  /** Reload the preview at the latest version (offered when stale). */
  onLoadLatest?: () => void;
}) {
  const html = useMemo(
    () => (article && article.kind !== "track" ? withRequestImages(renderArticlePreview(article.markdownBody || ""), article.headSha) : ""),
    [article]
  );

  const actions = (
    <>
      {pr ? (
        <a href={pr.htmlUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "ghost" })}>
          GitHub
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      ) : null}
      {onWithdraw ? (
        <Button size="sm" variant="ghost" icon={Undo2} onClick={onWithdraw}>
          Withdraw
        </Button>
      ) : null}
      {isMine && pr?.changesRequested ? (
        <Link href={article?.kind === "track" ? `/admin/tracks?revise=${pr.number}` : `/admin?revise=${pr.number}`} className={buttonClasses({ size: "sm", variant: "primary" })}>
          <GitPullRequestArrow className="h-4 w-4" aria-hidden />
          Load &amp; revise
        </Link>
      ) : null}
      {stale && canReview ? <span className="text-[13px] font-semibold text-warning">Load the latest version first</span> : null}
      {canReview && pr && isMine ? (
        <Button size="sm" variant="primary" icon={ShieldCheck} loading={approving} disabled={stale} onClick={onApprove}>
          {outcome?.label ?? "Publish"}
        </Button>
      ) : canReview && pr ? (
        <>
          <Button size="sm" onClick={onRequestChanges} disabled={stale}>
            Request changes
          </Button>
          <Button size="sm" variant="primary" icon={ShieldCheck} loading={approving} disabled={hasApproved || stale || outcome?.allowed === false} onClick={onApprove}>
            {hasApproved ? "Approved by you" : outcome?.label ?? "Approve"}
          </Button>
        </>
      ) : null}
    </>
  );

  return (
    <Drawer
      open={Boolean(article)}
      onClose={onClose}
      width="xl"
      title={article ? `Request #${article.pullNumber} · ${article.title}` : ""}
      headerActions={actions}
    >
      {article ? (
        <div className="bg-surface p-4 sm:p-6">
          {stale ? (
            <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-warning-bg p-3 text-sm text-warning">
              <p className="min-w-0 flex-1">This request changed since you opened it. Approve and Request changes are off until you load the latest version.</p>
              {onLoadLatest ? (
                <Button size="sm" variant="primary" onClick={onLoadLatest}>
                  Load the latest version
                </Button>
              ) : null}
            </div>
          ) : null}
          {change ? (
            <div
              data-testid="change-kind"
              className={`mb-4 rounded-lg border p-3 text-sm ${change.tone === "danger" ? "border-danger bg-danger-bg text-danger" : change.tone === "warning" ? "border-warning bg-warning-bg text-warning" : "border-border bg-bg"}`}
            >
              <p className="font-semibold">{change.label}</p>
              {change.liveUrl ? (
                <a href={change.liveUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 underline">
                  See the live page
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : null}
              {outcome && canReview ? <p className="mt-1 text-muted">{outcome.detail}</p> : null}
            </div>
          ) : outcome && canReview ? (
            <p className="mb-4 rounded-lg border border-border bg-bg p-3 text-sm text-muted">{outcome.detail}</p>
          ) : null}
          {article.placementLabel ? (
            <p className="mb-4 rounded-lg border border-border bg-bg p-3 text-sm">
              <span className="font-semibold">Placed in learning track:</span> {article.placementLabel}
            </p>
          ) : null}
          {article.kind === "track" && article.deleting ? (
            <p role="alert" className="mb-4 rounded-lg bg-danger-bg p-3 text-sm font-semibold text-danger">
              This request deletes the whole track below from the website. Blogs placed in it stay published as normal blogs.
            </p>
          ) : null}
          {article.kind === "track" && article.track ? (
            <div className="rounded-xl border border-border bg-white p-5 text-black">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Learning track proposal · /tracks/{article.slug}</p>
              <h2 className="mt-1 text-2xl font-black">{article.track.title}</h2>
              {article.track.summary ? <p className="mt-1 text-neutral-600">{article.track.summary}</p> : null}
              <div className="mt-5">
                <TrackView track={article.track} vertical={article.vertical} slug={article.slug || "preview"} placed={{}} readOnly />
              </div>
              <p className="mt-4 text-xs text-neutral-500">Blogs placed in each section by their authors appear after its links and videos on the live page.</p>
            </div>
          ) : null}
          {article.kind === "track" && !article.track ? (
            <div role="alert" className="rounded-lg bg-danger-bg p-4 text-sm text-danger">
              <p className="font-semibold">This track proposal is invalid and can&apos;t be approved. Request changes so the author can fix it:</p>
              <ul className="mt-2 list-disc pl-5">
                {(article.trackErrors || []).slice(0, 6).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {article.kind === "track" ? null : <ArticlePreview
            authorName={article.author}
            authorLogin={pr?.author || article.author}
            authorAvatar={pr?.authorAvatar}
            selectedVertical={article.vertical}
            title={article.title}
            coverImage={article.coverImage ? requestImageSrc(article.coverImage, article.headSha) : ""}
            html={html}
            summary={article.summary}
            tags={article.tags}
          />}
        </div>
      ) : null}
    </Drawer>
  );
}
