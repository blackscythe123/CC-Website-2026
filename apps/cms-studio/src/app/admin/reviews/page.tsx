"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useStudio } from "@/components/shell/StudioContext";
import { useToast } from "@/components/toast/ToastProvider";
import { approvalTarget } from "@/lib/governance";
import { authorRoleIn, reviewProgress } from "@/lib/reviewProgress";
import { isStaleReviewResponse, readApiJson } from "@/lib/hooks/apiClient";
import { shouldOpenFromAddress, useQueryState } from "@/lib/hooks/useStudioState";
import { REVIEW_TABS, afterApproval, afterChangesRequested, afterWithdraw, approveBlockedReason, effectiveTab, markPreviewSeen, type ReviewTab } from "@/components/reviews/reviewState";
import { approveOutcome, approvedToast, bulkApproveConfirm } from "@/components/reviews/approveOutcome";
import { changeKind } from "@/components/reviews/changeKind";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { Button, ConfirmDialog, EmptyState, Select, Skeleton, TabPanel, Tabs } from "@/components/ui";
import { verticalLabel } from "@/lib/verticals";
import { friendlyRequestTitle } from "@/lib/friendly";
import { AllCaughtUp, NoDrafts } from "@/components/illustrations";
import ReviewCard from "@/components/reviews/ReviewCard";
import ReviewPreviewDrawer, { type PreviewArticle } from "@/components/reviews/ReviewPreviewDrawer";
import RequestChangesDialog from "@/components/reviews/RequestChangesDialog";
import { CodeChanges, SectionsChanges } from "@/components/reviews/OtherChanges";
import {
  DEFAULT_FILTERS,
  KIND_LABELS,
  REVIEW_KINDS,
  REVIEW_SORTS,
  filterOptions,
  filterReviews,
  hasActiveFilters,
  type ReviewSort,
} from "@/components/reviews/reviewFilters";
import { bulkEligible, runBulkReview, summarizeBulk, type BulkAction, type BulkResponse, type BulkResult } from "@/components/reviews/reviewBulk";

const STALE_MESSAGE = "This article changed since you opened it. Reopen the preview to review the latest version.";

export default function ReviewsPage() {
  const { user, roleInfo, queue } = useStudio();
  const toast = useToast();
  const login = user.login.toLowerCase();
  const isReviewer = roleInfo?.role === "superadmin" || roleInfo?.role === "vertical_head" || roleInfo?.role === "deputy";

  // Role lists (loaded by the queue hook for reviewers) tell us each author's role.
  const roles = queue.roles;
  // Same predicate as the inbox / "Needs my review" / sidebar badge: role in the PR's vertical + the author's role.
  const canReview = (pr: ReviewPr) => queue.canReview(pr);

  const lists = useMemo(() => {
    const changes = queue.prs.filter((p) => p.changesRequested && p.author.toLowerCase() !== login);
    return { needs: queue.needsMyReview, changes, mine: queue.mine };
  }, [queue.prs, queue.mine, queue.needsMyReview, login]);

  // The tab and the open request live in the address, so a refresh or a shared link keeps them.
  const [requestedTab, setTab] = useQueryState("tab", "needs", REVIEW_TABS);
  const tab: ReviewTab = effectiveTab(requestedTab, isReviewer);
  const [prParam, setPrParam] = useQueryState("pr", "");
  const openedFromAddress = useRef<string | null>(null);

  // Filters and sort live in the address too.
  const [vertical, setVertical] = useQueryState("vertical", "all");
  const [author, setAuthor] = useQueryState("author", "all");
  const [kind, setKind] = useQueryState("kind", "all", ["all", ...REVIEW_KINDS]);
  const [sort, setSort] = useQueryState("sort", DEFAULT_FILTERS.sort, REVIEW_SORTS);

  // Bulk selection (request numbers) and the report of the last bulk action.
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkChangesOpen, setBulkChangesOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState<BulkAction | null>(null);
  const [bulkReport, setBulkReport] = useState<{ action: BulkAction; results: BulkResult[] } | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [approving, setApproving] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewArticle | null>(null);
  // Previews opened in this session (request + exact version) and what each one turned out to be.
  const [seenPreviews, setSeenPreviews] = useState<Set<string>>(new Set());
  const [previewInfo, setPreviewInfo] = useState<Record<number, PreviewArticle>>({});
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [changesFor, setChangesFor] = useState<ReviewPr | null>(null);
  const [sendingChanges, setSendingChanges] = useState(false);
  const [withdrawing, setWithdrawing] = useState<ReviewPr | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const canWithdraw = (pr: ReviewPr) =>
    pr.author.toLowerCase() === login || roleInfo?.role === "superadmin" || roleInfo?.rolesByVertical?.[pr.vertical] === "vertical_head";

  const withdraw = async () => {
    if (!withdrawing) return;
    setWithdrawBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/posts/withdraw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pullNumber: withdrawing.number }),
        })
      );
      if (!ok) throw new Error(data.error || "Couldn't withdraw this request");
      toast.success(data.message || `Request #${withdrawing.number} withdrawn`);
      const closed = withdrawing.number;
      setWithdrawing(null);
      setPreview(null);
      setPrParam("");
      queue.patch((prs) => afterWithdraw(prs, closed));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't withdraw this request");
    } finally {
      setWithdrawBusy(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await queue.refresh();
    setRefreshing(false);
  };

  const progressFor = (pr: ReviewPr) => {
    const authorRole =
      pr.author.toLowerCase() === login
        ? roleInfo?.rolesByVertical?.[pr.vertical] ?? roleInfo?.role ?? null
        : authorRoleIn(roles, pr.author, pr.vertical);
    return reviewProgress(authorRole, pr.approvers, roles ? roles.deputies[pr.vertical] || [] : null);
  };

  const authorRoleOf = (pr: ReviewPr) =>
    pr.author.toLowerCase() === login ? roleInfo?.rolesByVertical?.[pr.vertical] ?? roleInfo?.role ?? null : authorRoleIn(roles, pr.author, pr.vertical);

  /** What Approve will do for this request, from the same rules the server applies. */
  const outcomeFor = (pr: ReviewPr) => {
    const info = previewInfo[pr.number];
    const viewerRole = roleInfo?.role === "superadmin" ? "superadmin" : roleInfo?.rolesByVertical?.[pr.vertical] ?? null;
    return approveOutcome({
      viewerRole,
      authorRole: authorRoleOf(pr),
      liveAuthorRole: info?.baseAuthorUsername ? authorRoleIn(roles, info.baseAuthorUsername, pr.vertical) : null,
      approvers: pr.approvers,
      deputies: roles ? roles.deputies[pr.vertical] || [] : [],
      viewer: login,
      author: pr.author,
      isMine: pr.author.toLowerCase() === login,
    });
  };

  /** What kind of change this is: exact once the preview loaded, a hint from the draft name before. */
  const changeFor = (pr: ReviewPr) => {
    const info = previewInfo[pr.number];
    if (info) return changeKind({ kind: info.kind, isEdit: info.isEdit, deleting: info.deleting, slug: info.slug, vertical: pr.vertical });
    return changeKind({ vertical: pr.vertical, branch: pr.branch });
  };

  /** The head commit the reviewer saw: the open preview's if it is for this PR, else the list item's. */
  const seenHeadSha = (pr: ReviewPr) => (preview && preview.pullNumber === pr.number && preview.headSha ? preview.headSha : pr.headSha);

  /** 409 = the PR changed since it was opened: say so and reload the queue. */
  const handleStale = async () => {
    toast.error(STALE_MESSAGE);
    setPreview(null);
    setPrParam("");
    setChangesFor(null);
    await queue.refresh();
  };

  const approve = async (pr: ReviewPr) => {
    const expectedHeadSha = seenHeadSha(pr);
    if (!expectedHeadSha) {
      toast.error(STALE_MESSAGE);
      return;
    }
    const outcome = outcomeFor(pr);
    setApproving(pr.number);
    try {
      const res = await fetch("/api/posts/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pullNumber: pr.number, action: "approve", expectedHeadSha }),
      });
      const { ok, status, data } = await readApiJson(res);
      if (isStaleReviewResponse(status, data)) return await handleStale();
      if (!ok) throw new Error(data.error || "Couldn't approve this post");
      toast.success(approvedToast({ merged: data.merged === true, title: previewInfo[pr.number]?.title || friendlyRequestTitle(pr.title), outcome }));
      setPreview(null);
      setPrParam("");
      queue.patch((prs) => afterApproval(prs, pr.number, user.login, data.merged === true));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't approve this post");
    } finally {
      setApproving(null);
    }
  };

  const openPreview = async (pr: ReviewPr) => {
    // Setting ?pr= below must not make the address effect open (and fetch) the same request a second time.
    openedFromAddress.current = String(pr.number);
    setPreviewing(pr.number);
    try {
      const res = await fetch(`/api/posts/reviews?previewPullNumber=${pr.number}`);
      const { ok, data } = await readApiJson(res);
      if (!ok || !data.article) throw new Error(data.error || "Couldn't load the article");
      setPreview(data.article);
      if (data.article.headSha) setSeenPreviews((cur) => markPreviewSeen(cur, pr.number, data.article.headSha));
      setPreviewInfo((cur) => ({ ...cur, [pr.number]: data.article }));
      setPrParam(String(pr.number));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load the article");
    } finally {
      setPreviewing(null);
    }
  };

  // /admin/reviews?pr=N (an inbox link or a shared address) opens that request's preview once the queue is read.
  useEffect(() => {
    if (!prParam) openedFromAddress.current = null;
    if (!shouldOpenFromAddress(openedFromAddress.current, prParam, queue.loading)) return;
    openedFromAddress.current = prParam;
    const n = Number(prParam);
    const pr = queue.prs.find((p) => p.number === n);
    if (pr) void openPreview(pr);
    else toast.info(`Request #${prParam} isn't open any more.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.loading, queue.prs, prParam]);

  const sendChanges = async (reason: string) => {
    if (!changesFor) return;
    const expectedHeadSha = seenHeadSha(changesFor);
    if (!expectedHeadSha) {
      toast.error(STALE_MESSAGE);
      return;
    }
    setSendingChanges(true);
    try {
      const res = await fetch("/api/posts/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pullNumber: changesFor.number, action: "reject", reason, expectedHeadSha }),
      });
      const { ok, status, data } = await readApiJson(res);
      if (isStaleReviewResponse(status, data)) return await handleStale();
      if (!ok) throw new Error(data.error || "Couldn't send the feedback");
      toast.success(data.message || `Changes requested on request #${changesFor.number}`);
      const asked = changesFor.number;
      setChangesFor(null);
      setPreview(null);
      setPrParam("");
      queue.patch((prs) => afterChangesRequested(prs, asked, reason));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the feedback");
    } finally {
      setSendingChanges(false);
    }
  };

  const tabs = [
    { id: "needs", label: "Needs my review", shortLabel: "To review", count: lists.needs.length },
    { id: "changes", label: "Changes requested", shortLabel: "Changes", count: lists.changes.length },
    { id: "mine", label: "Mine", count: lists.mine.length },
  ];
  const filters = { vertical, author, kind, sort: sort as ReviewSort };
  const options = useMemo(() => filterOptions(lists[tab]), [lists, tab]);
  const current = useMemo(() => filterReviews(lists[tab], filters), [lists, tab, vertical, author, kind, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  // Bulk actions only apply to "Needs my review": requests the viewer may act on and did not write.
  const bulkable = useMemo(
    () => (tab === "needs" ? current.filter((p) => bulkEligible(p, login, canReview(p))) : []),
    [tab, current, login, queue.roles] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const selectedPrs = bulkable.filter((p) => selected.has(p.number));
  const toggle = (n: number, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(n);
      else next.delete(n);
      return next;
    });

  const sendBulk = async (action: BulkAction, reason = "") => {
    const targets = selectedPrs;
    if (!targets.length) return;
    setBulkBusy(action);
    setBulkReport(null);
    try {
      const results = await runBulkReview(targets, action, async (pr): Promise<BulkResponse> => {
        // Each request is sent on its own with the version the list showed; the server decides every one.
        const res = await fetch("/api/posts/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pullNumber: pr.number, action, expectedHeadSha: pr.headSha, ...(action === "reject" ? { reason } : {}) }),
        });
        return readApiJson(res);
      });
      setBulkReport({ action, results });
      queue.patch((prs) => {
        let next = prs;
        for (const r of results) {
          if (r.outcome === "published") next = afterApproval(next, r.number, user.login, true);
          else if (r.outcome === "recorded") next = afterApproval(next, r.number, user.login, false);
          else if (r.outcome === "changes_sent") next = afterChangesRequested(next, r.number, reason);
        }
        return next;
      });
      const refusedNumbers = new Set(results.filter((r) => r.outcome === "refused").map((r) => r.number));
      setSelected((cur) => new Set([...cur].filter((n) => refusedNumbers.has(n))));
      (refusedNumbers.size ? toast.info : toast.success)(summarizeBulk(results));
    } finally {
      setBulkBusy(null);
      setBulkChangesOpen(false);
    }
  };
  const previewPr = preview ? queue.prs.find((p) => p.number === preview.pullNumber) : undefined;
  // The queue moved on (new commits) while the preview was open: reviewing it would be reviewing an old version.
  const previewStale = Boolean(preview?.headSha && previewPr?.headSha && preview.headSha !== previewPr.headSha);

  const empty =
    tab === "needs" ? (
      <EmptyState illustration={AllCaughtUp} title="All caught up" body="Nothing in your verticals is waiting for your review." />
    ) : tab === "changes" ? (
      <EmptyState illustration={AllCaughtUp} title="No posts waiting on authors" body="Posts you've asked to change show up here until the author pushes revisions." />
    ) : (
      <EmptyState illustration={NoDrafts} title="You have no posts in review" body="Submit a post from the editor and it will show up here while reviewers look at it." />
    );

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Reviews</h1>
          <p className="mt-1 text-sm text-muted">
            {isReviewer
              ? `${lists.needs.length} ${lists.needs.length === 1 ? "post is" : "posts are"} waiting on you. Member posts need ${approvalTarget("member").label}.`
              : "Your posts that are waiting for a reviewer or need changes."}
          </p>
        </div>
        <Button size="sm" icon={RefreshCw} loading={refreshing} onClick={refresh}>
          Refresh
        </Button>
      </header>

      <div className="mt-5">
        {isReviewer ? <Tabs ariaLabel="Review lists" idPrefix="reviews" value={tab} onChange={(id) => setTab(id)} tabs={tabs} /> : null}
        <TabPanel id={tab} idPrefix="reviews">
          {!queue.loading && lists[tab].length > 0 ? (
            <div className="mb-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Select aria-label="Vertical" value={vertical} onChange={(e) => setVertical(e.target.value)}>
                  <option value="all">All verticals</option>
                  {options.verticals.map((v) => (
                    <option key={v} value={v}>
                      {verticalLabel(v)}
                    </option>
                  ))}
                </Select>
                <Select aria-label="Author" value={author} onChange={(e) => setAuthor(e.target.value)}>
                  <option value="all">All authors</option>
                  {options.authors.map((a) => (
                    <option key={a} value={a}>
                      @{a}
                    </option>
                  ))}
                </Select>
                <Select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="all">All kinds</option>
                  {options.kinds.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
                <Select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="oldest">Oldest first</option>
                  <option value="newest">Newest first</option>
                </Select>
              </div>
              {hasActiveFilters(filters) ? (
                <p className="text-[13px] text-muted">
                  Showing {current.length} of {lists[tab].length}.{" "}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => {
                      setVertical("all");
                      setAuthor("all");
                      setKind("all");
                    }}
                  >
                    Clear filters
                  </button>
                </p>
              ) : null}
              {bulkable.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2.5 text-sm">
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={selectedPrs.length === bulkable.length}
                      onChange={(e) => setSelected(e.target.checked ? new Set(bulkable.map((p) => p.number)) : new Set())}
                    />
                    {selectedPrs.length ? `${selectedPrs.length} selected` : "Select all"}
                  </label>
                  <span className="flex-1" />
                  <Button size="sm" disabled={!selectedPrs.length || bulkBusy !== null} onClick={() => setBulkChangesOpen(true)}>
                    Request changes on selected
                  </Button>
                  <Button size="sm" variant="primary" loading={bulkBusy === "approve"} disabled={!selectedPrs.length || bulkBusy !== null} onClick={() => setBulkApproveOpen(true)}>
                    Approve selected
                  </Button>
                </div>
              ) : null}
              {bulkReport ? (
                <div role="status" className="rounded-xl border border-border bg-bg p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{summarizeBulk(bulkReport.results)}</p>
                    <button type="button" className="text-[13px] font-semibold text-muted underline" onClick={() => setBulkReport(null)}>
                      Dismiss
                    </button>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {bulkReport.results.map((r) => (
                      <li key={r.number} className={r.outcome === "refused" ? "text-danger" : "text-muted"}>
                        <span className="font-medium text-text">#{r.number}</span> {r.title}: {r.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
          {queue.loading ? (
            <div className="space-y-3">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          ) : queue.error && queue.prs.length === 0 ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-danger-bg p-4 text-sm text-danger">
              <span className="min-w-0 flex-1">{queue.error}</span>
              <Button size="sm" loading={refreshing} onClick={refresh}>
                Retry
              </Button>
            </div>
          ) : current.length === 0 && lists[tab].length > 0 ? (
            <EmptyState illustration={AllCaughtUp} title="No requests match" body="Try different filters." />
          ) : current.length === 0 ? (
            empty
          ) : (
            <div className="space-y-3">
              {current.map((pr) => (
                <ReviewCard
                  key={pr.number}
                  pr={pr}
                  progress={progressFor(pr)}
                  isMine={pr.author.toLowerCase() === login}
                  canReview={canReview(pr)}
                  hasApproved={pr.approvers.some((a) => a.toLowerCase() === login)}
                  approving={approving === pr.number}
                  previewing={previewing === pr.number}
                  onPreview={() => openPreview(pr)}
                  onApprove={() => approve(pr)}
                  onRequestChanges={() => setChangesFor(pr)}
                  outcome={outcomeFor(pr)}
                  blockedReason={approveBlockedReason(seenPreviews, pr.number, pr.headSha)}
                  change={changeFor(pr)}
                  onWithdraw={canWithdraw(pr) ? () => setWithdrawing(pr) : undefined}
                  selection={bulkable.some((b) => b.number === pr.number) ? { checked: selected.has(pr.number), onChange: (on) => toggle(pr.number, on) } : undefined}
                />
              ))}
            </div>
          )}
        </TabPanel>
      </div>

      {/* Only articles and tracks are approved above. These two lists cover every other open change. */}
      <SectionsChanges />
      <CodeChanges items={queue.codeChanges} />

      <ReviewPreviewDrawer
        article={preview}
        pr={previewPr}
        canReview={previewPr ? canReview(previewPr) : false}
        isMine={previewPr ? previewPr.author.toLowerCase() === login : false}
        hasApproved={previewPr ? previewPr.approvers.some((a) => a.toLowerCase() === login) : false}
        stale={previewStale}
        approving={previewPr ? approving === previewPr.number : false}
        onClose={() => {
          setPreview(null);
          setPrParam("");
        }}
        onWithdraw={previewPr && canWithdraw(previewPr) ? () => setWithdrawing(previewPr) : undefined}
        onApprove={() => previewPr && approve(previewPr)}
        onRequestChanges={() => previewPr && setChangesFor(previewPr)}
        outcome={previewPr ? outcomeFor(previewPr) : undefined}
        change={previewPr ? changeFor(previewPr) : null}
        onLoadLatest={
          previewPr
            ? async () => {
                await queue.refresh();
                await openPreview(previewPr);
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={bulkApproveOpen}
        title="Approve the selected requests?"
        confirmLabel="Approve selected"
        loading={bulkBusy === "approve"}
        onCancel={() => setBulkApproveOpen(false)}
        onConfirm={async () => {
          await sendBulk("approve");
          setBulkApproveOpen(false);
        }}
        message={
          <div className="space-y-2">
            <p>{bulkApproveConfirm(selectedPrs.map(outcomeFor))}</p>
            <p>These are approved at the version shown in the list. Open a request first if you want to read it.</p>
          </div>
        }
      />
      <RequestChangesDialog
        pr={changesFor}
        bulkCount={bulkChangesOpen ? selectedPrs.length : 0}
        login={login}
        submitting={sendingChanges || bulkBusy === "reject"}
        onCancel={() => (bulkChangesOpen ? setBulkChangesOpen(false) : setChangesFor(null))}
        onSubmit={(reason) => (bulkChangesOpen ? void sendBulk("reject", reason) : void sendChanges(reason))}
      />
      <ConfirmDialog
        open={withdrawing !== null}
        title={`Withdraw request #${withdrawing?.number ?? ""}?`}
        confirmLabel="Withdraw"
        loading={withdrawBusy}
        onCancel={() => setWithdrawing(null)}
        onConfirm={withdraw}
        message={
          <p>
            “{withdrawing?.title}” is closed without being published and the draft is deleted. Nothing on the website changes. Copy anything you want to keep first.
          </p>
        }
      />
    </div>
  );
}
