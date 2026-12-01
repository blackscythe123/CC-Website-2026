"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, RefreshCw, Send } from "lucide-react";
import type { ClubRoles, RoleRequest, UserRoleType } from "@/lib/roles";
import { verticalLabel } from "@/lib/verticals";
import { useStudio } from "@/components/shell/StudioContext";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useQueryState } from "@/lib/hooks/useStudioState";
import { Button, ConfirmDialog, Dialog, Field, Input, Select, Skeleton, TabPanel, Tabs } from "@/components/ui";
import AssignRoleCard, { type CandidateUser } from "@/components/people/AssignRoleCard";
import { SuperadminsCard, VerticalTeams, type RemoveTarget } from "@/components/people/TeamCards";
import OfficeBearersCard from "@/components/people/OfficeBearersCard";
import { ApplicationsList, ApplyDialog, JoinVerticalView, type BulkDecision, type DecisionOutcome } from "@/components/people/Applications";
import BulkAddPanel from "@/components/people/BulkAddPanel";
import { ROLE_LABEL, applyReviewLocally, filterTeam, mergeConfirmedReviews, type RoleFilter } from "@/components/people/shared";
import { ALL_VERTICALS } from "@/lib/verticals";
import { seedPeople } from "@/lib/hooks/usePeople";

/** Where the names, titles and photos on the public People page are edited. */
const PEOPLE_PAGE_HREF = "/admin/sections?scope=club&type=people";

const TABS = ["team", "applications", "bulk"] as const;
/** GitHub reads lag a few seconds behind a write: re-read quietly after this long. */
const QUIET_REFRESH_MS = 3500;

export default function TeamAndRolesPage() {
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
  const [moving, setMoving] = useState<RemoveTarget | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [outcomes, setOutcomes] = useState<DecisionOutcome[]>([]);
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
            if (data.candidates) {
              setCandidates(data.candidates as CandidateUser[]);
              seedPeople(data.candidates as CandidateUser[]);
            }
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

  const move = async () => {
    if (!moving || !moveTo) return;
    setSaving(true);
    try {
      const data = await postRole({ action: "move", targetUsername: moving.username, role: moving.role, fromVertical: moving.vertical, vertical: moveTo });
      toast.success(data.message || `Moved @${moving.username}`);
      setMoving(null);
      setMoveTo("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not move this person");
    } finally {
      setSaving(false);
    }
  };

  const reviewMany = async (decisions: BulkDecision[]) => {
    if (reviewing || decisions.length === 0) return;
    setReviewing(true);
    try {
      const res = await fetch("/api/roles/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decisions }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Could not review these applications");
      const results = (data.results || []) as (DecisionOutcome & { action?: "approve" | "reject" })[];
      setOutcomes(results);
      for (const r of results) {
        if (!r.ok || !r.action) continue;
        confirmedReviews.current[r.requestId] = { status: r.action === "approve" ? "approved" : "rejected", reviewedBy: user.login };
        setRequests((list) => applyReviewLocally(list, r.requestId, r.action!, user.login));
      }
      const failed = results.filter((r) => !r.ok).length;
      if (failed) toast.info(`${results.length - failed} reviewed, ${failed} could not be. See the list below.`);
      else toast.success(`${results.length} ${results.length === 1 ? "application" : "applications"} reviewed`);
      if (data.roles) setRoles(data.roles as ClubRoles);
      if (quietTimer.current) clearTimeout(quietTimer.current);
      quietTimer.current = setTimeout(() => void load(), QUIET_REFRESH_MS);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not review these applications");
    } finally {
      setReviewing(false);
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
  const names = Object.fromEntries(candidates.filter((c) => c.name).map((c) => [c.login.toLowerCase(), c.name as string]));
  const shownRoles = roles ? filterTeam(roles, query, roleFilter, names) : null;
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
          <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Team &amp; roles</h1>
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

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        <p className="min-w-0 flex-1">Names, titles and photos on the public People page are edited in Sections → Club → People</p>
        <Link href={PEOPLE_PAGE_HREF} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-[13px] font-semibold hover:bg-surface">
          Edit the People page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <div className="mt-5">
        <Tabs
          ariaLabel="Team and roles"
          idPrefix="people"
          value={tab}
          onChange={(id) => setTab(id)}
          tabs={[
            { id: "team", label: "Team" },
            { id: "applications", label: "Applications", count: pendingCount },
            { id: "bulk", label: "Bulk add" },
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
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[12rem] flex-1">
                      <Field label="Search the team" htmlFor="team-search">
                        <Input id="team-search" type="search" placeholder="Name or GitHub username" value={query} onChange={(e) => setQuery(e.target.value)} />
                      </Field>
                    </div>
                    <div className="w-44">
                      <Field label="Role" htmlFor="team-role">
                        <Select id="team-role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}>
                          <option value="all">Everyone</option>
                          <option value="superadmin">Superadmins</option>
                          <option value="vertical_head">Vertical heads</option>
                          <option value="deputy">Deputies</option>
                          <option value="member">Members</option>
                        </Select>
                      </Field>
                    </div>
                  </div>
                  <SuperadminsCard roles={shownRoles!} roleInfo={roleInfo} onRemove={setRemoving} />
                  {roleInfo?.role === "superadmin" ? <OfficeBearersCard officeBearers={roles.office_bearers || []} onSaved={(list) => setRoles((r) => (r ? { ...r, office_bearers: list } : r))} /> : null}
                  <VerticalTeams roles={shownRoles!} roleInfo={roleInfo} onRemove={setRemoving} onMove={(t) => { setMoveTo(""); setMoving(t); }} />
                </>
              ) : null}
            </div>
          ) : tab === "bulk" ? (
            <BulkAddPanel roles={roles} roleInfo={roleInfo} onSaved={(r) => r && setRoles(r)} />
          ) : (
            <ApplicationsList requests={requests} roleInfo={roleInfo} saving={reviewing} onReview={review} onReviewMany={reviewMany} outcomes={outcomes} />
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
      <Dialog
        open={Boolean(moving)}
        onClose={saving ? () => {} : () => setMoving(null)}
        title="Move to another vertical"
        description={moving ? `@${moving.username} stays ${ROLE_LABEL[moving.role].toLowerCase()}, in the vertical you pick.` : undefined}
        footer={
          <>
            <Button onClick={() => setMoving(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} disabled={!moveTo} onClick={move}>
              Move
            </Button>
          </>
        }
      >
        <Field label="Move to" htmlFor="move-to">
          <Select id="move-to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            <option value="" disabled>
              Choose a vertical
            </option>
            {ALL_VERTICALS.filter((v) => v.slug !== moving?.vertical).map((v) => (
              <option key={v.slug} value={v.slug}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
      </Dialog>
      <ApplyDialog open={applyOpen} resetKey={applySent} submitting={applying} onClose={() => setApplyOpen(false)} onSubmit={apply} />
    </div>
  );
}
