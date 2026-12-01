"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import type { ClubRoles, UserRoleInfo } from "@/lib/roles";
import { verticalLabel } from "@/lib/verticals";
import { Badge, Button, Card, ConfirmDialog, Field, Textarea } from "@/components/ui";
import type { BadgeTone } from "@/components/ui/Badge";
import { readApiJson } from "@/lib/hooks/apiClient";
import { DESIGNATION_TITLES, actorFromRoles, parseBulkRoles, previewRows, type RowPreview, type RowStatus } from "./bulkParse";
import { ROLE_LABEL } from "./shared";

const TONE: Record<RowStatus, BadgeTone> = {
  valid: "success",
  people_only: "info",
  already: "neutral",
  replace_head: "warning",
  two_heads: "danger",
  duplicate: "danger",
  unknown_user: "danger",
  unknown_vertical: "danger",
  bad_row: "danger",
  superadmin: "neutral",
  not_allowed: "danger",
};
const LABEL: Record<RowStatus, string> = {
  valid: "Ready",
  people_only: "Page entry only",
  already: "Already has it",
  replace_head: "Replaces the Head",
  two_heads: "Two Heads",
  duplicate: "Listed twice",
  unknown_user: "No such GitHub user",
  unknown_vertical: "Unknown vertical",
  bad_row: "Can't read this row",
  superadmin: "Superadmin",
  not_allowed: "Not allowed",
};

/** Where the club People page entries are published (Sections, Club, People). */
const PEOPLE_SECTION_HREF = "/admin/sections?scope=club&type=people";

const INVITE_WORDS = { invited: "Invite sent", already_collaborator: "Already on the repository", failed: "Invite failed", not_needed: "Owner" } as const;
const ROLE_RESULT = { applied: "Role added", noop: "Nothing to change", skipped: "Skipped", none: "No Studio role" } as const;
const PEOPLE_RESULT = { requested: "Page entry requested", skipped: "Page entry skipped", not_requested: "No page entry" } as const;

interface BulkResult {
  login: string;
  role: keyof typeof ROLE_RESULT;
  message: string;
  invite?: keyof typeof INVITE_WORDS;
  people?: keyof typeof PEOPLE_RESULT;
  peopleMode?: "new" | "update";
  peopleNote?: string;
}
interface BulkResponse {
  committed: boolean;
  appliedCount: number;
  results: BulkResult[];
  peopleRequest: { pullNumber: number; prUrl: string } | null;
  peopleError: string | null;
  roles?: ClubRoles;
}

const SAMPLE = "1. Asha K - OSS - Lead - asha-k\n2. Ben R - Design - Sub Lead - benr\n3. Chi Z - Office Bearers - Vice President - chiz";

export default function BulkAddPanel({
  roles,
  roleInfo,
  onSaved,
}: {
  roles: ClubRoles | null;
  roleInfo: UserRoleInfo | null;
  /** Called with the roles the server returned so the Team tab is current. */
  onSaved: (roles: ClubRoles | null) => void;
}) {
  const [text, setText] = useState("");
  const [includePeople, setIncludePeople] = useState(true);
  const [exists, setExists] = useState<Record<string, boolean | undefined>>({});
  const [unchecked, setUnchecked] = useState<Set<number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<BulkResponse | null>(null);
  const asked = useRef<Set<string>>(new Set());

  const rows = useMemo(() => parseBulkRoles(text), [text]);
  const actor = useMemo(() => actorFromRoles(roles || { superadmins: [], vertical_heads: {}, deputies: {}, members: {} }, roleInfo?.username || ""), [roles, roleInfo]);
  const previews: RowPreview[] = useMemo(() => (roles ? previewRows(rows, roles, actor, exists) : []), [rows, roles, actor, exists]);

  // Look each new username up once (the server rate-limits this, so only the first 25 are looked up here;
  // the server checks every one again when you add them anyway).
  useEffect(() => {
    const todo = [...new Set(rows.filter((r) => r.problems.length === 0).map((r) => r.login.toLowerCase()))].filter((l) => !asked.current.has(l));
    if (todo.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const login of todo.slice(0, 25 - asked.current.size > 0 ? 25 - asked.current.size : 0)) {
        if (cancelled) return;
        asked.current.add(login);
        try {
          const { ok, data } = await readApiJson(await fetch(`/api/roles/check-user?username=${encodeURIComponent(login)}`));
          if (cancelled) return;
          if (ok && typeof data.exists === "boolean") setExists((m) => ({ ...m, [login]: data.exists }));
        } catch {
          /* leave it unchecked: the server checks again */
        }
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [rows]);

  const selectable = (i: number) => previews[i] && !previews[i].blocked;
  const isChecked = (i: number) => selectable(i) && !unchecked.has(i);
  const chosen = rows.map((_, i) => i).filter(isChecked);
  const willChangeRoles = chosen.filter((i) => previews[i].changesRole).length;
  const toggle = (i: number) =>
    setUnchecked((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = {
        includePeople,
        rows: chosen.map((i) => ({
          name: rows[i].name,
          login: rows[i].login,
          vertical: rows[i].vertical,
          team: rows[i].team,
          designation: rows[i].designation,
          role: rows[i].role,
          // The Head the preview showed; the server refuses the row if the live Head is someone else by now.
          ...(previews[i].status === "replace_head" && rows[i].vertical && previews[i].replaces?.[0] ? { replaces: { [rows[i].vertical as string]: previews[i].replaces![0] } } : {}),
        })),
      };
      const res = await fetch("/api/roles/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const { ok, data } = await readApiJson(res);
      if (!ok) throw new Error(data.error || "Couldn't add these people");
      setOutcome(data as BulkResponse);
      onSaved((data as BulkResponse).roles || null);
      setConfirming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add these people");
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };

  if (outcome) {
    return (
      <div className="space-y-4">
        <Card>
          <h2 className="text-[15px] font-bold">{outcome.committed ? `${outcome.appliedCount} added in one save` : "Nothing was changed in the team"}</h2>
          <p className="mt-1 text-sm text-muted">
            {outcome.peopleRequest ? (
              <>
                The People page entries are in request #{outcome.peopleRequest.pullNumber}. Publish it to put them on the site.
              </>
            ) : outcome.peopleError ? (
              <>The People page entries could not be requested: {outcome.peopleError}</>
            ) : (
              "No People page entries were requested."
            )}
          </p>
          {outcome.peopleRequest ? (
            <Link href={PEOPLE_SECTION_HREF} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-white hover:opacity-90">
              Open the People section to publish
            </Link>
          ) : null}
        </Card>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">GitHub</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Repository invite</th>
                <th className="px-3 py-2">People page</th>
              </tr>
            </thead>
            <tbody>
              {outcome.results.map((r, i) => (
                <tr key={`${r.login}-${i}`} className="border-t border-border align-top">
                  <td className="px-3 py-2 font-medium">@{r.login}</td>
                  <td className="px-3 py-2">
                    <Badge tone={r.role === "applied" ? "success" : r.role === "skipped" ? "danger" : "neutral"}>{ROLE_RESULT[r.role]}</Badge>
                    <div className="mt-1 text-xs text-muted">{r.message}</div>
                  </td>
                  <td className="px-3 py-2">{r.invite ? <Badge tone={r.invite === "failed" ? "danger" : r.invite === "invited" ? "success" : "neutral"}>{INVITE_WORDS[r.invite]}</Badge> : <span className="text-muted">None</span>}</td>
                  <td className="px-3 py-2">
                    {r.people ? (r.people === "requested" && r.peopleMode === "update" ? "Existing entry: title update requested" : PEOPLE_RESULT[r.people]) : ""}
                    {r.peopleNote ? <div className="mt-1 text-xs text-muted">{r.peopleNote}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          onClick={() => {
            setOutcome(null);
            setText("");
            setUnchecked(new Set());
          }}
        >
          Add more people
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="rounded-lg border border-border bg-surface p-3 text-[13px]">
          <p className="mb-1.5 font-semibold">How titles become roles</p>
          <ul className="space-y-1">
            {(Object.keys(DESIGNATION_TITLES) as (keyof typeof DESIGNATION_TITLES)[]).map((role) => (
              <li key={role}>
                <span className="text-muted">{DESIGNATION_TITLES[role].join(", ")}</span> gives <span className="font-semibold">{ROLE_LABEL[role]}</span>
              </li>
            ))}
            <li className="text-muted">Any other title (President, Vice President) only adds a People page entry.</li>
          </ul>
        </div>
        <Field
          label="Paste your list"
          htmlFor="bulk-text"
          hint="One person per line: Name - Vertical - Designation - GitHub username. Numbering is fine. Lead, Sub Lead and Member give a Studio role; other titles (President, Vice President) only add a People page entry."
        >
          <Textarea id="bulk-text" rows={8} value={text} placeholder={SAMPLE} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={includePeople} onChange={(e) => setIncludePeople(e.target.checked)} />
          <span>
            Also add them to the public People page (name, title and GitHub photo). This is sent as one request in Sections for you to publish. If someone already has an entry, only their title is updated (bio and photo stay).
          </span>
        </label>
      </Card>

      {rows.length > 0 && roles ? (
        <>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-8 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select every row that can be added"
                      checked={chosen.length > 0 && chosen.length === previews.filter((p) => !p.blocked).length}
                      onChange={(e) => setUnchecked(e.target.checked ? new Set() : new Set(rows.map((_, i) => i)))}
                    />
                  </th>
                  <th className="px-3 py-2">Person</th>
                  <th className="px-3 py-2">Vertical</th>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const p = previews[i];
                  return (
                    <tr key={`${r.index}-${r.login}`} className="border-t border-border align-top">
                      <td className="px-3 py-2">
                        <input type="checkbox" aria-label={`Add ${r.name || r.login}`} disabled={!selectable(i)} checked={isChecked(i)} onChange={() => toggle(i)} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{r.name || "(no name)"}</div>
                        <div className="text-xs text-muted">@{r.login || "?"}</div>
                      </td>
                      <td className="px-3 py-2">{r.vertical ? verticalLabel(r.vertical) : r.team === "office-bearers" ? "Office bearers" : r.team === "pr" ? "PR" : r.verticalText || "?"}</td>
                      <td className="px-3 py-2">
                        {r.designation || "?"}
                        {r.role ? <div className="text-xs text-muted">Studio role: {ROLE_LABEL[r.role]}</div> : null}
                      </td>
                      <td className="px-3 py-2">
                        {p ? (
                          <>
                            <Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge>
                            <div className="mt-1 text-xs text-muted">{p.message}</div>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" icon={Users} disabled={chosen.length === 0} onClick={() => setConfirming(true)}>
              Add {chosen.length} {chosen.length === 1 ? "person" : "people"}
            </Button>
            <span className="text-[13px] text-muted">
              {rows.length - chosen.length} left out · {willChangeRoles} role {willChangeRoles === 1 ? "change" : "changes"} in one save
            </span>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title={`Add ${chosen.length} ${chosen.length === 1 ? "person" : "people"}?`}
        tone="primary"
        loading={saving}
        confirmLabel="Add them"
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
        message={
          <p>
            {willChangeRoles} role {willChangeRoles === 1 ? "change is" : "changes are"} saved to the club’s records in one go, and each new person gets an invite to the repository.
            {includePeople ? " Their People page entries are sent as one request for you to publish." : ""}
            {chosen.some((i) => previews[i].status === "replace_head") ? " Some rows replace the current Head of a vertical; the old Head becomes a Deputy there." : ""}
          </p>
        }
      />
    </div>
  );
}
