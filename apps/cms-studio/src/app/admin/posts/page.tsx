"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";
import { useStudio } from "@/components/shell/StudioContext";
import { useToast } from "@/components/toast/ToastProvider";
import { ALL_VERTICALS, CLUB_VERTICAL, verticalLabel } from "@/lib/verticals";
import { friendlyDate } from "@/lib/friendly";
import { Badge, Button, ConfirmDialog, EmptyState, Input, Select, Skeleton } from "@/components/ui";
import { NoArticles } from "@/components/illustrations";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useQueryState } from "@/lib/hooks/useStudioState";
import { pendingRequests, postKey, requestSentMessage, restoreKey, type PendingRequests } from "@/components/articles/articleState";
import ArticleRow, { type PublishedPost } from "@/components/articles/ArticleRow";
import { canSelectForUnpublish, filterUnpublished, runBulkUnpublish, summarizeUnpublish, type UnpublishResult } from "@/components/articles/articlesBulk";
import RepurposeDrawer, { type RepurposePack } from "@/components/articles/RepurposeDrawer";

export default function ArticlesPage() {
  const { user, queue } = useStudio();
  const toast = useToast();

  const [posts, setPosts] = useState<PublishedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useQueryState("q", "");
  const [vertical, setVertical] = useQueryState("vertical", "all", ["all", CLUB_VERTICAL.slug, ...ALL_VERTICALS.map((v) => v.slug)]);
  // Requests sent from this screen (GitHub's reads lag, so they are remembered here as well as read from the open requests).
  const [sentHere, setSentHere] = useState<PendingRequests>({ unpublish: new Set(), restore: new Set() });
  const pending = useMemo(() => pendingRequests(queue.prs, sentHere), [queue.prs, sentHere]);

  const [unpublishing, setUnpublishing] = useState<PublishedPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Bulk unpublish: ticked articles (`vertical/slug`), the confirm dialog and the per-article report.
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkReport, setBulkReport] = useState<UnpublishResult[] | null>(null);
  const [unpubQuery, setUnpubQuery] = useQueryState("uq", "");

  const [unpublished, setUnpublished] = useState<{ vertical: string; slug: string; title: string; removedAt: string }[]>([]);
  const [restoring, setRestoring] = useState<{ vertical: string; slug: string; title: string } | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  const [repurposeFor, setRepurposeFor] = useState<PublishedPost | null>(null);
  const [pack, setPack] = useState<RepurposePack | null>(null);
  const [packLoading, setPackLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/posts/manage");
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't load articles");
      setPosts(data.posts || []);
      // Heads/Superadmins also see recently unpublished articles they can restore (others get an empty list).
      if ((data.posts || []).some((p: PublishedPost) => p.canDelete)) {
        const r = await fetch("/api/posts/restore");
        const { ok: restoreOk, data: u } = await readApiJson(r);
        setUnpublished(restoreOk && Array.isArray(u.posts) ? u.posts : []);
      } else {
        setUnpublished([]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load articles");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter(
      (p) =>
        (vertical === "all" || p.vertical === vertical) &&
        (!q || p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q) || p.author.toLowerCase().includes(q))
    );
  }, [posts, query, vertical]);

  const selectable = useMemo(() => filtered.filter((p) => canSelectForUnpublish(p, pending.unpublish)), [filtered, pending]);
  const tickedPosts = useMemo(() => selectable.filter((p) => ticked.has(postKey(p.vertical, p.slug))), [selectable, ticked]);
  const shownUnpublished = useMemo(() => filterUnpublished(unpublished, unpubQuery, vertical), [unpublished, unpubQuery, vertical]);

  const bulkUnpublish = async () => {
    const targets = tickedPosts;
    if (!targets.length) return;
    setBulkBusy(true);
    try {
      const results = await runBulkUnpublish(targets, async (p) =>
        readApiJson(
          await fetch("/api/posts/manage", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ vertical: p.vertical, slug: p.slug }),
          })
        )
      );
      setBulkReport(results);
      const sent = results.filter((r) => r.outcome === "sent");
      setSentHere((p) => ({ ...p, unpublish: new Set([...p.unpublish, ...sent.map((r) => postKey(r.vertical, r.slug))]) }));
      setTicked(new Set(results.filter((r) => r.outcome === "refused").map((r) => postKey(r.vertical, r.slug))));
      (sent.length === results.length ? toast.success : toast.info)(summarizeUnpublish(results));
      setBulkConfirm(false);
      await load();
    } finally {
      setBulkBusy(false);
    }
  };

  const openRepurpose = async (post: PublishedPost) => {
    setRepurposeFor(post);
    setPack(null);
    setPackLoading(true);
    try {
      const res = await fetch(`/api/posts/repurpose?vertical=${encodeURIComponent(post.vertical)}&slug=${encodeURIComponent(post.slug)}`);
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't generate posts for this article");
      setPack(data as unknown as RepurposePack);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't generate posts for this article");
    } finally {
      setPackLoading(false);
    }
  };

  const unpublish = async () => {
    if (!unpublishing) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/posts/manage", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vertical: unpublishing.vertical, slug: unpublishing.slug }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't unpublish the article");
      toast.success(requestSentMessage("unpublish", unpublishing.title, typeof data.pullNumber === "number" ? data.pullNumber : undefined));
      const sent = postKey(unpublishing.vertical, unpublishing.slug);
      setSentHere((p) => ({ ...p, unpublish: new Set(p.unpublish).add(sent) }));
      setUnpublishing(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't unpublish the article");
    } finally {
      setDeleting(false);
    }
  };

  const restore = async () => {
    if (!restoring) return;
    setRestoreBusy(true);
    try {
      const res = await fetch("/api/posts/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vertical: restoring.vertical, slug: restoring.slug }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't restore the article");
      toast.success(requestSentMessage("restore", restoring.title, typeof data.pullNumber === "number" ? data.pullNumber : undefined));
      const sent = restoreKey(restoring.vertical, restoring.title);
      setSentHere((p) => ({ ...p, restore: new Set(p.restore).add(sent) }));
      setRestoring(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't restore the article");
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Articles</h1>
          <p className="mt-1 text-sm text-muted">
            Published articles. Anyone in a vertical can propose an edit; heads can unpublish and restore in their vertical; superadmins anywhere.
          </p>
        </div>
        <Button size="sm" icon={RefreshCw} loading={refreshing} onClick={refresh}>
          Refresh
        </Button>
      </header>

      {unpublishing || restoring ? (
        <p role="status" className="mt-3 text-[13px] font-medium text-muted">
          Confirm in the dialog to send the request.
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="articles-search" className="sr-only">
            Search articles
          </label>
          <Input id="articles-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title, slug or author" className="pl-9" />
        </div>
        <label htmlFor="articles-vertical" className="sr-only">
          Vertical
        </label>
        <Select id="articles-vertical" value={vertical} onChange={(e) => setVertical(e.target.value)} className="sm:w-56">
          <option value="all">All verticals</option>
          {[CLUB_VERTICAL, ...ALL_VERTICALS].map((v) => (
            <option key={v.slug} value={v.slug}>
              {v.name}
            </option>
          ))}
        </Select>
      </div>
      <p className="mt-3 text-[13px] text-muted" aria-live="polite">
        {loading ? "Loading…" : `${filtered.length} of ${posts.length} articles`}
      </p>

      {selectable.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2.5 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={tickedPosts.length === selectable.length}
              onChange={(e) => setTicked(e.target.checked ? new Set(selectable.map((p) => postKey(p.vertical, p.slug))) : new Set())}
            />
            {tickedPosts.length ? `${tickedPosts.length} selected` : "Select all you can unpublish"}
          </label>
          <span className="flex-1" />
          <Button size="sm" variant="danger" icon={Trash2} disabled={!tickedPosts.length || bulkBusy} onClick={() => setBulkConfirm(true)}>
            Unpublish selected
          </Button>
        </div>
      ) : null}
      {bulkReport ? (
        <div role="status" className="mt-3 rounded-xl border border-border bg-bg p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">{summarizeUnpublish(bulkReport)}</p>
            <button type="button" className="text-[13px] font-semibold text-muted underline" onClick={() => setBulkReport(null)}>
              Dismiss
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {bulkReport.map((r) => (
              <li key={postKey(r.vertical, r.slug)} className={r.outcome === "refused" ? "text-danger" : "text-muted"}>
                <span className="font-medium text-text">{r.title}</span>: {r.outcome === "sent" ? `request${r.pullNumber ? ` #${r.pullNumber}` : ""} sent, it stays live until approved` : r.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 space-y-3">
        {loading ? (
          <>
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </>
        ) : filtered.length === 0 ? (
          <EmptyState
            illustration={NoArticles}
            title={posts.length ? "No articles match" : "No published articles yet"}
            body={posts.length ? "Try a different search or vertical." : "Approved posts show up here once they're merged."}
            action={
              posts.length ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setVertical("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          filtered.map((post) => (
            <ArticleRow key={`${post.vertical}-${post.slug}`} post={post} pending={pending.unpublish.has(postKey(post.vertical, post.slug)) ? "unpublish" : null} onRepurpose={() => openRepurpose(post)} onUnpublish={() => setUnpublishing(post)}
              selection={
                canSelectForUnpublish(post, pending.unpublish)
                  ? {
                      checked: ticked.has(postKey(post.vertical, post.slug)),
                      onChange: (on) =>
                        setTicked((cur) => {
                          const next = new Set(cur);
                          if (on) next.add(postKey(post.vertical, post.slug));
                          else next.delete(postKey(post.vertical, post.slug));
                          return next;
                        }),
                    }
                  : undefined
              }
            />
          ))
        )}
      </div>

      {unpublished.length ? (
        <section className="mt-8 space-y-2" aria-labelledby="unpublished-heading">
          <h2 id="unpublished-heading" className="text-[13px] font-bold uppercase tracking-wide text-muted">
            Recently unpublished
          </h2>
          <label htmlFor="unpublished-search" className="sr-only">
            Search recently unpublished
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input id="unpublished-search" type="search" value={unpubQuery} onChange={(e) => setUnpubQuery(e.target.value)} placeholder="Search recently unpublished" className="pl-9" />
          </div>
          {shownUnpublished.length === 0 ? <p className="text-sm text-muted">Nothing matches. Try a different search or vertical.</p> : null}
          {shownUnpublished.map((p) => (
            <div key={`${p.vertical}/${p.slug}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-bg p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.title}</p>
                <p className="text-[13px] text-muted">
                  {verticalLabel(p.vertical)}
                  {p.removedAt ? ` · taken off the website ${friendlyDate(p.removedAt.slice(0, 10))}` : ""}
                </p>
              </div>
              {pending.restore.has(restoreKey(p.vertical, p.title)) ? (
                <Badge tone="warning">Restore requested</Badge>
              ) : (
                <Button size="sm" icon={RotateCcw} onClick={() => setRestoring(p)}>
                  Restore
                </Button>
              )}
            </div>
          ))}
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(restoring)}
        title="Restore this article?"
        tone="primary"
        loading={restoreBusy}
        confirmLabel="Send restore request"
        onConfirm={restore}
        onCancel={() => setRestoring(null)}
        message={
          <p>
            “{restoring?.title}” is put back exactly as it was (same address, author and date, so its comments return). It goes live after the request is approved.
          </p>
        }
      />

      <ConfirmDialog
        open={bulkConfirm}
        title={`Request to unpublish ${tickedPosts.length} articles?`}
        loading={bulkBusy}
        confirmLabel="Send unpublish requests"
        onConfirm={bulkUnpublish}
        onCancel={() => setBulkConfirm(false)}
        message={
          <>
            <p>One unpublish request is sent for each article below, under your GitHub account (@{user.login}). Each needs its own approval and stays live until then.</p>
            <ul className="max-h-40 list-disc space-y-0.5 overflow-auto pl-5 text-text">
              {tickedPosts.map((p) => (
                <li key={postKey(p.vertical, p.slug)}>{p.title}</li>
              ))}
            </ul>
          </>
        }
      />

      <RepurposeDrawer title={repurposeFor?.title ?? null} loading={packLoading} pack={pack} onClose={() => setRepurposeFor(null)} />

      <ConfirmDialog
        open={Boolean(unpublishing)}
        title="Request to unpublish this article?"
        loading={deleting}
        confirmLabel="Send unpublish request"
        onConfirm={unpublish}
        onCancel={() => setUnpublishing(null)}
        message={
          unpublishing ? (
            <>
              <p>
                <strong className="text-text">“{unpublishing.title}”</strong> will be requested for removal from {unpublishing.vertical === "club" ? "club announcements" : unpublishing.vertical}.
              </p>
              <p className="rounded-lg bg-warning-bg p-3 text-warning">
                This sends an unpublish request under your GitHub account (@{user.login}). It needs approval before the article is removed and stays live until then.
              </p>
            </>
          ) : null
        }
      />
    </div>
  );
}
