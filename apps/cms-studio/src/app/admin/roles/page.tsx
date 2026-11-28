"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Send } from "lucide-react";
import type { ClubRoles, RoleRequest, UserRoleType } from "@/lib/roles";
import { verticalLabel } from "@/lib/verticals";
import { useStudio } from "@/components/shell/StudioContext";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useQueryState } from "@/lib/hooks/useStudioState";
import { Button, ConfirmDialog, Skeleton, TabPanel, Tabs } from "@/components/ui";
import AssignRoleCard, { type CandidateUser } from "@/components/people/AssignRoleCard";
import { SuperadminsCard, VerticalTeams, type RemoveTarget } from "@/components/people/TeamCards";
import { ApplicationsList, ApplyDialog, JoinVerticalView } from "@/components/people/Applications";
import { ROLE_LABEL, applyReviewLocally, mergeConfirmedReviews } from "@/components/people/shared";

const TABS = ["team", "applications"] as const;
/** GitHub reads lag a few seconds behind a write: re-read quietly after this long. */
const QUIET_REFRESH_MS = 3500;

export default function PeoplePage() {
  const { user, roleInfo } = useStudio();
  const toast = useToast();
  const canManage = roleInfo?.role === "superadmin" || roleInfo?.role === "vertical_head" || roleInfo?.role === "deputy";
  // Superadmins already hold every vertical, so there is nothing for them to apply to.
  const canApply = roleInfo?.role !== "superadmin";

  const [roles, setRoles] = useState<ClubRoles | null>(null);
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [requests, setRequests] = useState<RoleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  // Reviewing an application has its own flag: two applications can't be reviewed at the same time,
  // and the role form is locked while one is being saved.
  const [reviewing, setReviewing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tabRaw, setTab] = useQueryState("tab", "team", TABS);
  const tab = tabRaw as (typeof TABS)[number];
  const confirmedReviews = useRef<Record<string, { status: string; reviewedBy: string }>>({});
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (quietTimer.current) clearTimeout(quietTimer.current);
    },
    []
  );
  const [removing, setRemoving] = useState<RemoveTarget | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  /** Bumped after each successful send so the Apply form starts empty next time. */
  const [applySent, setApplySent] = useState(0);

  const load = useCallback(async () => {
    let failed: string | null = null;
    const jobs: Promise<void>[] = [
      fetch("/api/roles/requests")
        .then((r) => readApiJson(r))
        .then(({ ok, data }) => {
          if (!ok) throw new Error(data.error || "Couldn't load applications");
          setRequests(mergeConfirmedReviews((data.requests || []) as RoleRequest[], confirmedReviews.current));
        })
        .catch((err) => {
          failed = err instanceof Error ? err.message : "Couldn't load applications";
        }),
    ];
    if (canManage) {
      jobs.push(
        fetch("/api/roles")
          .then((r) => readApiJson(r))
          .then(({ ok, data }) => {
            if (!ok) throw new Error(data.error || "Couldn't load the team");
            if (data.roles) setRoles(data.roles as ClubRoles);
            if (data.candidates) setCandidates(data.candidates as CandidateUser[]);
          })
          .catch((err) => {
            failed = failed || (err instanceof Error ? err.message : "Couldn't load the team");
          })
      );
    }
    await Promise.all(jobs);
    setLoadError(failed);
    if (failed) toast.error(failed);
    setLoading(false);
  }, [canManage, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const postRole = async (body: object) => {
    const res = await fetch("/api/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const { ok, data } = await readApiJson(res);
    if (!ok) throw new Error(data.error || "Couldn't update the role");
    if (data.roles) setRoles(data.roles);
    return data;
  };

  const assign = async ({ username, role, vertical }: { username: string; role: UserRoleType; vertical?: string }) => {
    setSaving(true);
    try {
      const data = await postRole({ action: "assign", targetUsername: username, role, vertical });
      // "already has that role" changed nothing: say so instead of a green "saved".
      if (data.noop) toast.info(data.message || `@${username} already has that role`);
      else toast.success(data.message || `@${username} is now ${ROLE_LABEL[role]}`);
      return !data.noop;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the role");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setSaving(true);
    try {
      const data = await postRole({ action: "remove", targetUsername: removing.username, role: removing.role, vertical: removing.vertical });
      if (data.noop) toast.info(data.message || `@${removing.username} didn't have that role`);
      else toast.success(data.message || `Removed @${removing.username}`);
      setRemoving(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't remove the role");
    } finally {
      setSaving(false);
    }
  };

  const review = async (requestId: string, action: "approve" | "reject", assignedRole?: "member" | "deputy" | "vertical_head") => {
    if (reviewing) return;
    setReviewing(true);
    try {
      const target = requests.find((r) => r.id === requestId);
      const res = await fetch("/api/roles/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action, assignedRole, expectedRole: target?.requestedRole, expectedVertical: target?.vertical }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || `Couldn't ${action} the application`);
      toast.success(data.message || `Application ${action === "approve" ? "approved" : "rejected"}`);
      // Show the decision now and keep the roles the server returned; an immediate re-read would be stale.
      confirmedReviews.current[requestId] = { status: action === "approve" ? "approved" : "rejected", reviewedBy: user.login };
      setRequests((list) => applyReviewLocally(list, requestId, action, user.login));
      if (data.roles) setRoles(data.roles as ClubRoles);
      if (quietTimer.current) clearTimeout(quietTimer.current);
      quietTimer.current = setTimeout(() => void load(), QUIET_REFRESH_MS);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Couldn't ${action} the application`);
    } finally {
      setReviewing(false);
    }
  };

  const apply = async (input: { vertical: string; requestedRole: string; note: string }) => {
    setApplying(true);
    try {
      const res = await fetch("/api/roles/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't send your application");
      toast.success(data.message || "Application sent");
      setApplyOpen(false);
      setApplySent((n) => n + 1);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send your application");
    } finally {
      setApplying(false);
    }
  };

  const myPending = requests.filter((r) => r.status === "pending" && r.username.toLowerCase() === user.login.toLowerCase());
  const pendingCount = requests.filter((r) => r.status === "pending").length;

  if (!canManage) {
    return (
      <div className="px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="sr-only">Join a vertical</h1>
        {loading ? <Skeleton className="mx-auto h-64 max-w-xl" /> : <JoinVerticalView myPending={myPending} onApply={() => setApplyOpen(true)} />}
        <ApplyDialog open={applyOpen} resetKey={applySent} submitting={applying} onClose={() => setApplyOpen(false)} onSubmit={apply} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">People</h1>
          <p className="mt-1 text-sm text-muted">Roles go Member → Deputy → Vertical head → Superadmin. Changes are saved to the club’s records.</p>
        </div>
        <div className="flex gap-2">
          {canApply ? (
            <Button size="sm" variant="ghost" icon={Send} onClick={() => setApplyOpen(true)}>
              Apply
            </Button>
          ) : null}
          <Button size="sm" icon={RefreshCw} loading={refreshing} onClick={refresh}>
            Refresh
          </Button>
        </div>
      </header>

      <div className="mt-5">
        <Tabs
          ariaLabel="People"
          idPrefix="people"
          value={tab}
          onChange={(id) => setTab(id)}
          tabs={[
            { id: "team", label: "Team" },
            { id: "applications", label: "Applications", count: pendingCount },
          ]}
        />
        {loadError && !loading ? (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-danger-bg p-3 text-sm text-danger">
            <span className="min-w-0 flex-1">{loadError}</span>
            <Button size="sm" onClick={refresh}>
              Retry
            </Button>
          </div>
        ) : null}
        {removing ? <p className="mt-3 text-[13px] font-medium text-muted">Confirm in the dialog to remove this role.</p> : null}
        <TabPanel id={tab} idPrefix="people">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : tab === "team" ? (
            <div className="space-y-4">
              <AssignRoleCard roleInfo={roleInfo} roles={roles} candidates={candidates} saving={saving || reviewing} onAssign={assign} />
              {roles ? (
                <>
                  <SuperadminsCard roles={roles} roleInfo={roleInfo} onRemove={setRemoving} />
                  <VerticalTeams roles={roles} roleInfo={roleInfo} onRemove={setRemoving} />
                </>
              ) : null}
            </div>
          ) : (
            <ApplicationsList requests={requests} roleInfo={roleInfo} saving={reviewing} onReview={review} />
          )}
        </TabPanel>
      </div>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this role?"
        loading={saving}
        confirmLabel="Remove"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
        message={
          removing ? (
            <p>
              <strong className="text-text">@{removing.username}</strong> will no longer be {ROLE_LABEL[removing.role].toLowerCase()}
              {removing.vertical ? ` of ${verticalLabel(removing.vertical)}` : ""}. This is saved to the club’s records straight away.
            </p>
          ) : null
        }
      />
      <ApplyDialog open={applyOpen} resetKey={applySent} submitting={applying} onClose={() => setApplyOpen(false)} onSubmit={apply} />
    </div>
  );
}
