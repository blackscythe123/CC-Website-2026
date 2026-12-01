"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, GitPullRequest, ListTree, Pencil, Plus, RefreshCw, Undo2 } from "lucide-react";
import type { Track } from "@coding-club/content-schema/tracks";
import { useStudio } from "@/components/shell/StudioContext";
import { useToast } from "@/components/toast/ToastProvider";
import { ALL_VERTICALS, getVertical } from "@/lib/verticals";
import { friendlyRequestTitle } from "@/lib/friendly";
import { readApiJson } from "@/lib/hooks/apiClient";
import { createLatestGuard, useQueryState } from "@/lib/hooks/useStudioState";
import {
  newTrackRequest,
  parseEditParam,
  reconcileTrackRequests,
  reviewsLink,
  savedMessage,
  verticalFromSearch,
  type PendingTrackRequests,
} from "@/components/tracks/trackState";
import { emptyTrack, toEditable } from "@/lib/trackEditor";
import { Badge, Button, buttonClasses, Card, ConfirmDialog, EmptyState, Select, Skeleton } from "@/components/ui";
import { NoArticles } from "@/components/illustrations";
import TrackEditor, { type TrackEditorTarget } from "@/components/tracks/TrackEditor";

interface TrackOutline {
  slug: string;
  title: string;
  topics: { id: string; title: string; subtopics: { id: string; title: string }[] }[];
}

/**
 * Learning tracks: Vertical Heads (and Superadmins) create and edit their vertical's topic trees.
 * Every save opens or updates a request; the vertical's Head or a Superadmin publishes it (their own included).
 */
export default function TracksPage() {
  const { user, roleInfo, queue } = useStudio();
  const toast = useToast();

  const manageable = useMemo(
    () =>
      roleInfo?.role === "superadmin"
        ? ALL_VERTICALS
        : ALL_VERTICALS.filter((v) => roleInfo?.rolesByVertical?.[v.slug] === "vertical_head"),
    [roleInfo]
  );
  // The chosen vertical, the open editor and an open revision live in the address, so a refresh keeps your place.
  const [verticalParam, setVertical, verticalRead] = useQueryState("vertical", "");
  const [, setEditParam] = useQueryState("edit", "");
  const [, setReviseParam] = useQueryState("revise", "");
  // Nothing is loaded until the address has been read, or the first vertical would be fetched and then replaced.
  const vertical = !verticalRead ? "" : manageable.some((v) => v.slug === verticalParam) ? verticalParam : manageable[0]?.slug ?? "";
  const latestLoad = useRef(createLatestGuard());

  const [tracks, setTracks] = useState<TrackOutline[] | null>(null);
  const [editor, setEditor] = useState<TrackEditorTarget | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [withdrawing, setWithdrawing] = useState<{ number: number; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Requests this screen opened or closed, shown over GitHub's list until it catches up (it lags a few seconds).
  const [pending, setPending] = useState<PendingTrackRequests>({ added: [], closed: [] });
  const lateRead = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeEditor = () => {
    setEditor(null);
    setEditParam("");
    setReviseParam("");
  };

  const requestDelete = async () => {
    if (!editor?.slug) return;
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/tracks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vertical: editor.vertical, slug: editor.slug, mode: "delete" }),
        })
      );
      if (!ok) throw new Error(data.error || "Couldn't request deleting the track");
      toast.success("Deletion request saved. Publish it from Reviews; the track stays live until then.");
      setPending((p) => ({
        ...p,
        added: [
          ...p.added,
          newTrackRequest({ pullNumber: data.pullNumber, prUrl: data.prUrl || "", branch: data.branch || `track/${editor.vertical}/remove-${editor.slug}`, vertical: editor.vertical, title: `Delete track “${editor.slug}”`, author: user.login }),
        ],
      }));
      setConfirmDelete(false);
      closeEditor();
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't request deleting the track");
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!withdrawing) return;
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/posts/withdraw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pullNumber: withdrawing.number }),
        })
      );
      if (!ok) throw new Error(data.error || "Couldn't withdraw this request");
      toast.success("Request withdrawn.");
      const closed = withdrawing.number;
      setPending((p) => ({ ...p, closed: [...p.closed, closed] }));
      setWithdrawing(null);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't withdraw this request");
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(
    async (quiet = false) => {
    if (!vertical) return;
    const id = latestLoad.current.begin();
    if (!quiet) setTracks(null);
    try {
      const { ok, data } = await readApiJson(await fetch(`/api/tracks?vertical=${encodeURIComponent(vertical)}`));
      if (!latestLoad.current.isLatest(id)) return;
      if (!ok) throw new Error(data.error || "Couldn't load the tracks");
      setTracks(Array.isArray(data.tracks) ? data.tracks : []);
    } catch (err) {
      if (!latestLoad.current.isLatest(id)) return;
      if (!quiet) toast.error(err instanceof Error ? err.message : "Couldn't load the tracks");
      if (!quiet) setTracks([]);
    }
    },
    [vertical, toast]
  );
  useEffect(() => {
    void load();
  }, [load]);

  /** Re-read now, and once more shortly after: GitHub's lists can lag a few seconds behind a change. */
  function refreshAll() {
    void queue.refresh();
    void load(true);
    if (lateRead.current) clearTimeout(lateRead.current);
    lateRead.current = setTimeout(() => {
      void queue.refresh();
      void load(true);
    }, 4000);
  }
  useEffect(
    () => () => {
      if (lateRead.current) clearTimeout(lateRead.current);
    },
    []
  );
  const manualRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([Promise.resolve(queue.refresh()), load(true)]);
    } finally {
      setRefreshing(false);
    }
  };

  const verticalName = getVertical(vertical)?.name || vertical;
  const openPrs = reconcileTrackRequests(queue.prs, pending).filter((p) => p.kind === "track" && p.vertical === vertical);

  const startNew = (v = vertical) => {
    setEditor({ vertical: v, verticalName: getVertical(v)?.name || v, mode: "create", slug: null, initial: emptyTrack(), placedCounts: {} });
    setEditParam("new");
  };

  const startEdit = async (slug: string, v = vertical) => {
    setOpening(slug);
    try {
      const { ok, data } = await readApiJson(await fetch(`/api/tracks?vertical=${encodeURIComponent(v)}&slug=${encodeURIComponent(slug)}`));
      if (!ok) throw new Error(data.error || "Couldn't open that track");
      setEditor({ vertical: v, verticalName: getVertical(v)?.name || v, mode: "edit", slug, initial: toEditable(data.track as Track), placedCounts: data.placedCounts || {} });
      setEditParam(slug);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't open that track");
      setEditParam("");
    } finally {
      setOpening(null);
    }
  };

  const startRevise = useCallback(
    async (prNumber: number) => {
      setOpening(`pr-${prNumber}`);
      try {
        const { ok, data } = await readApiJson(await fetch(`/api/posts/reviews?previewPullNumber=${prNumber}`));
        const a = data.article;
        if (!ok || !a) throw new Error(data.error || `Couldn't load that request`);
        if (a.kind !== "track") throw new Error("That request is an article, not a track. Open it from Write instead.");
        if (!a.track) {
          throw new Error("That request's track file is invalid (it was changed outside the Studio). Withdraw it and start a new one.");
        }
        let placedCounts: Record<string, number> = {};
        const published = await readApiJson(await fetch(`/api/tracks?vertical=${encodeURIComponent(a.vertical)}&slug=${encodeURIComponent(a.slug)}`));
        if (published.ok) placedCounts = published.data.placedCounts || {};
        setVertical(a.vertical);
        setReviseParam(String(prNumber));
        setEditParam("");
        setEditor({
          vertical: a.vertical,
          verticalName: getVertical(a.vertical)?.name || a.vertical,
          mode: published.ok ? "edit" : "create",
          slug: a.slug,
          initial: toEditable(a.track as Track),
          placedCounts,
          pullNumber: prNumber,
          headSha: a.headSha,
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Couldn't load that request`);
        setReviseParam("");
      } finally {
        setOpening(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toast]
  );

  // On first load, reopen what the address says: ?revise=<request> (also used by Reviews), ?edit=new or ?edit=<track>.
  // The revise number is dropped from the address when that editor closes, so a refresh afterwards doesn't reopen it.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || manageable.length === 0) return;
    restored.current = true;
    const search = window.location.search;
    const n = Number(new URLSearchParams(search).get("revise"));
    if (n > 0) return void startRevise(n);
    const v = verticalFromSearch(search, manageable.map((m) => m.slug));
    const e = parseEditParam(new URLSearchParams(search).get("edit"));
    if (e.kind === "new") startNew(v);
    else if (e.kind === "slug") void startEdit(e.slug, v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manageable]);

  const submit = async (slug: string, track: Track): Promise<boolean> => {
    if (!editor) return false;
    setSubmitting(true);
    try {
      const res = await fetch("/api/tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vertical: editor.vertical,
          slug,
          track,
          mode: editor.mode,
          pullNumber: editor.pullNumber,
          expectedHeadSha: editor.headSha,
        }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't submit the track");
      toast.success(savedMessage(Boolean(editor.pullNumber)));
      if (!editor.pullNumber) {
        const opened = newTrackRequest({ pullNumber: data.pullNumber, prUrl: data.prUrl || "", branch: data.branch || "", vertical: editor.vertical, title: `feat(${editor.vertical}): track ${track.title}`, author: user.login });
        setPending((p) => ({ ...p, added: [...p.added, opened] }));
      }
      closeEditor();
      refreshAll();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't submit the track");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  if (manageable.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState
          illustration={NoArticles}
          title="Tracks are managed by Vertical Heads"
          body="Your Vertical Head organises the learning tracks. You can still put your blog into a track from Write → Submit → “Where does this go?”."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Learning tracks</h1>
          <p className="mt-1 text-sm text-muted">
            Topic trees for your vertical&apos;s portal. Members add their blogs from the editor; you organise topics, links and videos here.
          </p>
        </div>
        {!editor ? (
          <div className="flex gap-2">
            <Button size="sm" icon={RefreshCw} loading={refreshing} onClick={() => void manualRefresh()}>
              Refresh
            </Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => startNew()} disabled={!vertical}>
              New track
            </Button>
          </div>
        ) : null}
      </header>

      {editor ? (
        <div className="mt-5">
          <h2 className="mb-3 text-lg font-bold">
            {editor.pullNumber ? `Revising a request` : editor.mode === "edit" ? "Edit track" : "New track"} · {editor.verticalName}
          </h2>
          <TrackEditor
            key={`${editor.vertical}/${editor.slug ?? "new"}/${editor.pullNumber ?? ""}`}
            target={editor}
            login={user.login}
            submitting={submitting}
            onSubmit={submit}
            onCancel={closeEditor}
            onDelete={editor.mode === "edit" && !editor.pullNumber ? () => setConfirmDelete(true) : undefined}
          />
        </div>
      ) : (
        <>
          {manageable.length > 1 ? (
            <div className="mt-5">
              <label htmlFor="tracks-vertical" className="sr-only">
                Vertical
              </label>
              <Select id="tracks-vertical" value={vertical} onChange={(e) => {
                  setVertical(e.target.value);
                  setEditParam("");
                }} className="sm:w-64">
                {manageable.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {openPrs.length ? (
            <section className="mt-5 space-y-2" aria-labelledby="open-track-prs">
              <h2 id="open-track-prs" className="text-[13px] font-bold uppercase tracking-wide text-muted">
                Requests waiting to be published
              </h2>
              {openPrs.map((pr) => (
                <Card key={pr.number} className="flex flex-wrap items-center gap-3">
                  <GitPullRequest className="h-4 w-4 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-semibold" title={pr.title}>{friendlyRequestTitle(pr.title)}</span>
                  {pr.changesRequested ? <Badge tone="warning">Changes requested</Badge> : <Badge>In review</Badge>}
                  <a href={pr.htmlUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "ghost" })}>
                    View on GitHub <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  <a href={reviewsLink(pr.number)} className={buttonClasses({ size: "sm", variant: "primary" })}>
                    Publish
                  </a>
                  {pr.author.toLowerCase() === user.login.toLowerCase() || roleInfo?.role === "superadmin" || roleInfo?.rolesByVertical?.[vertical] === "vertical_head" ? (
                    <>
                      <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setWithdrawing({ number: pr.number, title: friendlyRequestTitle(pr.title) })}>
                        Withdraw
                      </Button>
                      {/^track\/[a-z0-9-]+\/remove-/.test(pr.branch) ? null : (
                        <Button size="sm" icon={Pencil} loading={opening === `pr-${pr.number}`} onClick={() => void startRevise(pr.number)}>
                          Revise
                        </Button>
                      )}
                    </>
                  ) : null}
                </Card>
              ))}
            </section>
          ) : null}

          <section className="mt-5 space-y-2" aria-labelledby="published-tracks">
            <h2 id="published-tracks" className="text-[13px] font-bold uppercase tracking-wide text-muted">
              Published in {verticalName}
            </h2>
            {tracks === null ? (
              <>
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </>
            ) : tracks.length === 0 ? (
              <EmptyState
                illustration={NoArticles}
                title="No tracks yet"
                body="Create a track like “DSA Sheet” or “Internship Prep”: topics, subtopics, links and videos, with blogs added by their authors."
                action={
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => startNew()}>
                    New track
                  </Button>
                }
              />
            ) : (
              tracks.map((t) => (
                <Card key={t.slug} className="flex flex-wrap items-center gap-3">
                  <ListTree className="h-4 w-4 text-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.title}</p>
                    <p className="text-[13px] text-muted">
                      {t.topics.length} topic{t.topics.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <a
                    href={`https://${getVertical(vertical)?.domain}/tracks/${t.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ size: "sm", variant: "ghost" })}
                  >
                    View <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  <Button size="sm" icon={Pencil} loading={opening === t.slug} onClick={() => void startEdit(t.slug)}>
                    Edit
                  </Button>
                </Card>
              ))
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete the track “${editor?.initial.title || editor?.slug || ""}”?`}
        confirmLabel="Request deletion"
        loading={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={requestDelete}
        message={(() => {
          const placed = Object.values(editor?.placedCounts || {}).reduce((a, b) => a + b, 0);
          return (
            <>
              <p>This opens a deletion request. The track stays live until it is published from Reviews by the vertical&apos;s Head or a Superadmin.</p>
              <p className={placed ? "rounded-lg bg-warning-bg p-3 text-warning" : ""}>
                {placed
                  ? `${placed} published blog${placed === 1 ? " is" : "s are"} placed in it. ${placed === 1 ? "It stays published as a normal blog but leaves the track." : "They stay published as normal blogs but leave the track."} Readers' ticks and the track's comment threads stay on GitHub but are no longer shown.`
                  : "No published blogs are placed in it."}
              </p>
            </>
          );
        })()}
      />
      <ConfirmDialog
        open={withdrawing !== null}
        title="Withdraw this request?"
        confirmLabel="Withdraw"
        loading={busy}
        onCancel={() => setWithdrawing(null)}
        onConfirm={withdraw}
        message={<p>“{withdrawing?.title}” is closed without changing the website and nothing is published.</p>}
      />
    </div>
  );
}
