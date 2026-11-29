"use client";

import { useEffect, useState } from "react";
import { Clock, Send } from "lucide-react";
import type { RoleRequest, UserRoleInfo, UserRoleType } from "@/lib/roles";
import { ALL_VERTICALS, verticalLabel } from "@/lib/verticals";
import { assignableRoles } from "@/lib/governance";
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, Select, Textarea, VerticalIcon } from "@/components/ui";
import { NoApplications } from "@/components/illustrations";
import { ROLE_LABEL, actorRoleIn, visibleApplications } from "./shared";

/** The Apply form starts with no vertical chosen: nobody applies to AI / ML by accident. */
export const APPLY_DEFAULT_VERTICAL = "";
export const applicationReady = (vertical: string) => vertical !== "" && ALL_VERTICALS.some((v) => v.slug === vertical);

type RequestRole = "member" | "deputy" | "vertical_head";

const STATUS_TONE = { pending: "warning", approved: "success", rejected: "danger" } as const;

export interface BulkDecision {
  requestId: string;
  action: "approve" | "reject";
  assignedRole: RequestRole;
  expectedRole: RequestRole;
  expectedVertical: string;
}

export interface DecisionOutcome {
  requestId: string;
  ok: boolean;
  message: string;
  invite?: "invited" | "already_collaborator" | "failed";
}

const INVITE_WORDS = { invited: "invite sent", already_collaborator: "already on the repository", failed: "invite failed" } as const;

export function ApplicationsList({
  requests,
  roleInfo,
  saving,
  onReview,
  onReviewMany,
  outcomes,
}: {
  requests: RoleRequest[];
  roleInfo: UserRoleInfo | null;
  saving: boolean;
  onReview: (id: string, action: "approve" | "reject", role?: RequestRole) => void;
  onReviewMany?: (decisions: BulkDecision[]) => void;
  /** What happened to each application in the last bulk review. */
  outcomes?: DecisionOutcome[];
}) {
  const [assigned, setAssigned] = useState<Record<string, RequestRole>>({});
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  if (requests.length === 0) {
    return <EmptyState illustration={NoApplications} title="No applications yet" body="Requests to join a vertical or move up a role show up here." />;
  }

  const shown = visibleApplications(requests, filter);
  const resolvedCount = requests.length - visibleApplications(requests, "pending").length;
  const canEvaluateReq = (req: RoleRequest) => {
    const options = assignableRoles(actorRoleIn(roleInfo, req.vertical)).filter((r): r is RequestRole => r !== "superadmin");
    return req.status === "pending" && options.length > 0 && (actorRoleIn(roleInfo, req.vertical) === "superadmin" || options.includes(req.requestedRole));
  };
  const reviewable = shown.filter(canEvaluateReq);
  const pickedNow = reviewable.filter((r) => picked.has(r.id));
  const decide = (action: "approve" | "reject") =>
    onReviewMany?.(
      pickedNow.map((r) => ({ requestId: r.id, action, assignedRole: assigned[r.id] || r.requestedRole, expectedRole: r.requestedRole, expectedVertical: r.vertical }))
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Show applications" className="inline-flex rounded-lg border border-border p-0.5 text-[13px]">
          {(["pending", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-md px-2.5 py-1 font-medium ${filter === f ? "bg-surface text-text" : "text-muted"}`}
            >
              {f === "pending" ? "Pending" : `All (${requests.length})`}
            </button>
          ))}
        </div>
        {filter === "pending" && resolvedCount > 0 ? <span className="text-xs text-muted">{resolvedCount} resolved, hidden</span> : null}
        {onReviewMany && reviewable.length > 0 ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[13px]">
              <input
                type="checkbox"
                checked={pickedNow.length === reviewable.length}
                onChange={(e) => setPicked(e.target.checked ? new Set(reviewable.map((r) => r.id)) : new Set())}
              />
              Select all
            </label>
            <Button size="sm" disabled={saving || pickedNow.length === 0} onClick={() => decide("reject")}>
              Reject selected ({pickedNow.length})
            </Button>
            <Button size="sm" variant="primary" disabled={saving || pickedNow.length === 0} onClick={() => decide("approve")}>
              Approve selected ({pickedNow.length})
            </Button>
          </div>
        ) : null}
      </div>
      {outcomes && outcomes.length > 0 ? (
        <ul aria-label="Results of the last review" className="space-y-1 rounded-lg border border-border bg-surface p-3 text-[13px]">
          {outcomes.map((o) => (
            <li key={o.requestId} className={o.ok ? "" : "text-danger"}>
              #{o.requestId}: {o.message}
              {o.invite ? ` (${INVITE_WORDS[o.invite]})` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {shown.length === 0 ? <p className="py-6 text-center text-sm text-muted">Nothing is waiting for review.</p> : null}
      {shown.map((req) => {
        const options = assignableRoles(actorRoleIn(roleInfo, req.vertical)).filter((r): r is RequestRole => r !== "superadmin");
        const chosen = assigned[req.id] || req.requestedRole;
        const adjusted = chosen !== req.requestedRole;
        // Mirror the server rule: you can only evaluate an application for a role you are allowed to grant
        const canEvaluate = actorRoleIn(roleInfo, req.vertical) === "superadmin" || options.includes(req.requestedRole);
        return (
          <Card key={req.id} className="flex flex-col gap-3 sm:flex-row sm:items-start">
            {onReviewMany && canEvaluateReq(req) ? (
              <input
                type="checkbox"
                aria-label={`Select the application from @${req.username}`}
                className="mt-2"
                checked={picked.has(req.id)}
                onChange={(e) =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(req.id);
                    else n.delete(req.id);
                    return n;
                  })
                }
              />
            ) : null}
            <Avatar src={req.avatarUrl} login={req.username} size={36} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">@{req.username}</span>
                {req.displayName ? <span className="text-sm text-muted">{req.displayName}</span> : null}
                <Badge tone={STATUS_TONE[req.status]}>{req.status === "pending" ? "Pending" : req.status === "approved" ? "Approved" : "Rejected"}</Badge>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
                <span className="inline-flex items-center gap-1">
                  <VerticalIcon slug={req.vertical} className="h-3.5 w-3.5" />
                  {verticalLabel(req.vertical)}
                </span>
                <span>· wants {ROLE_LABEL[req.requestedRole as UserRoleType]}</span>
                <span className="inline-flex items-center gap-1">
                  · <Clock className="h-3.5 w-3.5" aria-hidden /> {new Date(req.createdAt).toLocaleDateString()}
                </span>
              </p>
              {req.note ? <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm">&ldquo;{req.note}&rdquo;</p> : null}
              {req.reviewedBy ? <p className="mt-1.5 text-xs text-muted">Reviewed by @{req.reviewedBy}</p> : null}
            </div>
            {req.status === "pending" && !canEvaluate ? (
              <span className="text-xs text-muted sm:max-w-[16rem] sm:text-right">
                Needs {req.requestedRole === "vertical_head" ? "a Superadmin" : "the Vertical Head or a Superadmin"}
              </span>
            ) : null}
            {req.status === "pending" && canEvaluate && options.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 sm:max-w-[16rem] sm:justify-end">
                {options.length > 1 ? (
                  <>
                    <label htmlFor={`assign-${req.id}`} className="sr-only">
                      Approve as
                    </label>
                    <Select
                      id={`assign-${req.id}`}
                      value={chosen}
                      disabled={saving}
                      onChange={(e) => setAssigned((m) => ({ ...m, [req.id]: e.target.value as RequestRole }))}
                      className="h-8 w-auto text-[13px]"
                    >
                      {options.map((o) => (
                        <option key={o} value={o}>
                          {ROLE_LABEL[o]}
                        </option>
                      ))}
                    </Select>
                  </>
                ) : null}
                <Button size="sm" onClick={() => onReview(req.id, "reject")} disabled={saving}>
                  Reject
                </Button>
                <Button size="sm" variant="primary" onClick={() => onReview(req.id, "approve", chosen)} disabled={saving}>
                  {adjusted ? `Approve as ${ROLE_LABEL[chosen]}` : "Approve"}
                </Button>
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

export function ApplyDialog({
  open,
  resetKey = 0,
  submitting,
  onClose,
  onSubmit,
}: {
  open: boolean;
  /** Changes after each successful send: the form goes back to its defaults. */
  resetKey?: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (input: { vertical: string; requestedRole: RequestRole; note: string }) => void;
}) {
  const [vertical, setVertical] = useState(APPLY_DEFAULT_VERTICAL);
  const [role, setRole] = useState<RequestRole>("member");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (resetKey === 0) return;
    setVertical(APPLY_DEFAULT_VERTICAL);
    setRole("member");
    setNote("");
  }, [resetKey]);

  return (
    <Dialog
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Apply to a vertical"
      description="A head or superadmin of the vertical reviews your application."
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" icon={Send} loading={submitting} disabled={!applicationReady(vertical)} onClick={() => onSubmit({ vertical, requestedRole: role, note: note.trim() })}>
            Send application
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Vertical" htmlFor="apply-vertical">
          <Select id="apply-vertical" value={vertical} onChange={(e) => setVertical(e.target.value)}>
            <option value="" disabled>
              Choose a vertical
            </option>
            {ALL_VERTICALS.map((v) => (
              <option key={v.slug} value={v.slug}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Role" htmlFor="apply-role">
          <Select id="apply-role" value={role} onChange={(e) => setRole(e.target.value as RequestRole)}>
            <option value="member">Member — write articles</option>
            <option value="deputy">Deputy — also review articles</option>
            <option value="vertical_head">Vertical head — lead the vertical</option>
          </Select>
        </Field>
        <Field label="Note" htmlFor="apply-note" hint="Optional — background, interests or a portfolio link">
          <Textarea id="apply-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

export function JoinVerticalView({ myPending, onApply }: { myPending: RoleRequest[]; onApply: () => void }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Card className="text-center">
        <NoApplications className="mx-auto h-24 w-auto" />
        <h2 className="mt-3 text-lg font-bold tracking-tight">{myPending.length ? "Your application is being reviewed" : "Join a vertical"}</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">
          {myPending.length
            ? "A head or superadmin will approve it soon. You can keep writing drafts meanwhile."
            : "To submit articles, ask to join one of the club's verticals."}
        </p>
        <Button variant={myPending.length ? "secondary" : "primary"} icon={Send} onClick={onApply} className="mt-4">
          {myPending.length ? "Apply to another vertical" : "Apply to a vertical"}
        </Button>
      </Card>
      {myPending.map((req) => (
        <Card key={req.id} className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-info-bg text-info">
            <VerticalIcon slug={req.vertical} />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-semibold">
              {verticalLabel(req.vertical)} · {ROLE_LABEL[req.requestedRole as UserRoleType]}
            </div>
            <div className="text-muted">Sent {new Date(req.createdAt).toLocaleString()}</div>
            {req.note ? <div className="mt-1 truncate text-muted">&ldquo;{req.note}&rdquo;</div> : null}
          </div>
          <Badge tone="warning">Pending</Badge>
        </Card>
      ))}
    </div>
  );
}
