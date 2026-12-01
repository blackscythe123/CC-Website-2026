"use client";

import Link from "next/link";
import { ExternalLink, Lock, Pencil, Share2, Trash2 } from "lucide-react";
import { publicPostUrl, verticalLabel } from "@/lib/verticals";
import { friendlyDate } from "@/lib/friendly";
import { Badge, Button, VerticalIcon, buttonClasses } from "@/components/ui";
import { pendingHref, pendingLabel } from "./articleState";

export interface PublishedPost {
  slug: string;
  vertical: string;
  title: string;
  date: string;
  author: string;
  summary: string;
  canDelete: boolean;
  /** May open an edit request for it. */
  canEdit?: boolean;
}

export default function ArticleRow({
  post,
  pending = null,
  onRepurpose,
  onUnpublish,
  selection,
}: {
  post: PublishedPost;
  /** An unpublish request is already open for this article. */
  pending?: "unpublish" | null;
  onRepurpose: () => void;
  onUnpublish: () => void;
  /** Bulk unpublish: when given, a checkbox is shown on the row. */
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
}) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-bg p-4 shadow-card sm:flex-row sm:items-center sm:gap-5">
      {selection ? (
        <input
          type="checkbox"
          checked={selection.checked}
          onChange={(e) => selection.onChange(e.target.checked)}
          aria-label={`Select ${post.title}`}
          className="h-4 w-4 shrink-0 self-start sm:self-center"
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge tone={post.vertical === "club" ? "accent" : "info"}>
            <VerticalIcon slug={post.vertical} className="h-3 w-3" />
            {verticalLabel(post.vertical)}
          </Badge>
          <span className="text-[13px] text-muted">
            {post.date ? friendlyDate(post.date) : "Date not set"} · {post.author}
          </span>
          {pending ? (
            <Link href={pendingHref()} title="Open it in Reviews, where it is approved or published" className="rounded-full focus-visible:outline-2">
              <Badge tone="warning">{pendingLabel(pending)} · open in Reviews</Badge>
            </Link>
          ) : null}
        </div>
        <h3 className="mt-1.5 text-[15px] font-bold leading-snug tracking-tight">{post.title}</h3>
        {post.summary ? <p className="mt-1 line-clamp-2 text-sm text-muted">{post.summary}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <a href={publicPostUrl(post.vertical, post.slug)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "ghost" })}>
          Read
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
        {post.canEdit ? (
          <Link href={`/admin?edit=${post.vertical}/${post.slug}`} className={buttonClasses({ size: "sm" })}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit
          </Link>
        ) : null}
        <Button size="sm" icon={Share2} onClick={onRepurpose} title="Generate posts for X, LinkedIn, Discord and WhatsApp">
          Repurpose
        </Button>
        {post.canDelete ? (
          <Button size="sm" variant="danger" icon={Trash2} onClick={onUnpublish} disabled={Boolean(pending)} title={pending ? "An unpublish request is already waiting for approval" : undefined}>
            Unpublish
          </Button>
        ) : (
          <Badge tone="neutral" icon={Lock} title="Only this vertical's head or a superadmin can unpublish it">
            Protected
          </Badge>
        )}
      </div>
    </article>
  );
}
