"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { SECTION_TYPES, validateSectionsConfig, VERTICAL_SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";
import { Badge, Button, Card, ConfirmDialog, Field, IconButton, Input, Select } from "@/components/ui";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { scopeName } from "./sectionForms";

export interface ManagedVertical {
  vertical: string;
  editors: Record<string, string[]>;
  people: { login: string; role: string }[];
}

type ConfigType = (typeof VERTICAL_SECTION_TYPES)[number];
interface Row {
  type: ConfigType;
  on: boolean;
  title: string;
}

function rowsFrom(data: { sections?: { type: ConfigType; title?: string }[] } | null): Row[] {
  const listed = data?.sections ?? [];
  const on: Row[] = listed.map((s) => ({ type: s.type, on: true, title: s.title ?? "" }));
  const off: Row[] = VERTICAL_SECTION_TYPES.filter((t) => !listed.some((s) => s.type === t)).map((type) => ({ type, on: false, title: "" }));
  return [...on, ...off];
}

/** Which sections the vertical's portal shows, in what order, under what name. */
export function ConfigPanel({
  scope,
  data,
  submitting,
  onSubmit,
}: {
  scope: string;
  data: { sections?: { type: ConfigType; title?: string }[] } | null;
  submitting: boolean;
  onSubmit: (data: unknown) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(data));
  const [showErrors, setShowErrors] = useState(false);
  const payload = { version: 1, sections: rows.filter((r) => r.on).map((r) => ({ type: r.type, ...(r.title.trim() ? { title: r.title.trim() } : {}) })) };
  const errors = validateSectionsConfig(payload).errors;
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));

  return (
    <Card className="space-y-3">
      <div>
        <h3 className="text-base font-bold">Shown on the portal</h3>
        <p className="mt-0.5 text-sm text-muted">
          Choose which sections {scopeName(scope)}&apos;s website shows, and in what order. Blogs are always shown.
        </p>
      </div>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.type} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
            <label className="flex min-w-36 flex-1 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} className="h-4 w-4" />
              {SECTION_TYPES[r.type].label}
            </label>
            <Input
              aria-label={`Custom title for ${SECTION_TYPES[r.type].label}`}
              placeholder="Custom title (optional)"
              maxLength={40}
              disabled={!r.on}
              className="w-48"
              value={r.title}
              onChange={(e) => patch(i, { title: e.target.value })}
            />
            <IconButton icon={ArrowUp} size="sm" label={`Move ${SECTION_TYPES[r.type].label} up`} disabled={i === 0} onClick={() => move(i, -1)} />
            <IconButton icon={ArrowDown} size="sm" label={`Move ${SECTION_TYPES[r.type].label} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
          </li>
        ))}
      </ul>
      {showErrors && errors.length ? (
        <ul className="list-disc rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex justify-end">
        <Button
          variant="primary"
          loading={submitting}
          onClick={() => {
            setShowErrors(true);
            if (!errors.length) onSubmit(payload);
          }}
        >
          Save as a request
        </Button>
      </div>
    </Card>
  );
}

type Pending = { kind: "editor"; vertical: string; type: string; login: string; action: "grant" | "revoke" } | { kind: "prHead"; login: string; action: "grant" | "revoke" };

async function postEditors(body: Record<string, unknown>) {
  const { ok, data } = await readApiJson(
    await fetch("/api/sections/editors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  );
  if (!ok) throw new Error(data.error || "Couldn't save access");
}

/** Who may edit which section of a vertical, and (for Superadmins) the PR Heads. */
export function AccessPanel({
  managed,
  prHeads,
  onChanged,
}: {
  managed: ManagedVertical | null;
  prHeads?: string[];
  onChanged: () => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [newHead, setNewHead] = useState("");

  const run = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await postEditors(
        pending.kind === "prHead"
          ? { prHead: pending.login, action: pending.action }
          : { vertical: pending.vertical, type: pending.type, login: pending.login, action: pending.action }
      );
      toast.success("Access saved.");
      setPending(null);
      setNewHead("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save access");
    } finally {
      setBusy(false);
    }
  };

  const confirmText = pending
    ? pending.kind === "prHead"
      ? `${pending.action === "grant" ? "Make" : "Remove"} @${pending.login} ${pending.action === "grant" ? "a PR Head? They will be able to edit every People entry." : "as a PR Head?"}`
      : `${pending.action === "grant" ? "Give" : "Take away"} @${pending.login} ${pending.action === "grant" ? "access to edit" : "access to"} ${SECTION_TYPES[pending.type as SectionType]?.label ?? pending.type}?`
    : "";

  return (
    <>
      {managed ? (
        <Card className="space-y-3">
          <div>
            <h3 className="text-base font-bold">Who can edit what</h3>
            <p className="mt-0.5 text-sm text-muted">Give Members and Deputies of {scopeName(managed.vertical)} access to a section. Changes apply right away.</p>
          </div>
          <ul className="space-y-3">
            {VERTICAL_SECTION_TYPES.map((t) => {
              const granted = managed.editors[t] || [];
              const options = managed.people.filter((p) => !granted.some((g) => g.toLowerCase() === p.login.toLowerCase()));
              const pick = picks[t] || "";
              return (
                <li key={t} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-semibold">{SECTION_TYPES[t].label}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {granted.length === 0 ? <span className="text-[13px] text-muted">Only Heads and Superadmins so far.</span> : null}
                    {granted.map((g) => (
                      <Badge key={g} tone="accent">
                        @{g}
                        <button
                          type="button"
                          aria-label={`Remove @${g} from ${SECTION_TYPES[t].label}`}
                          className="ml-0.5 rounded-full hover:text-danger"
                          onClick={() => setPending({ kind: "editor", vertical: managed.vertical, type: t, login: g, action: "revoke" })}
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Select
                      aria-label={`Add someone to ${SECTION_TYPES[t].label}`}
                      className="w-56"
                      value={pick}
                      onChange={(e) => setPicks((p) => ({ ...p, [t]: e.target.value }))}
                    >
                      <option value="">{options.length ? "Pick a person..." : "No one left to add"}</option>
                      {options.map((p) => (
                        <option key={p.login} value={p.login}>
                          @{p.login} ({p.role})
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      icon={Plus}
                      disabled={!pick}
                      onClick={() => setPending({ kind: "editor", vertical: managed.vertical, type: t, login: pick, action: "grant" })}
                    >
                      Add
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {prHeads ? (
        <Card className="space-y-3">
          <div>
            <h3 className="text-base font-bold">PR Heads</h3>
            <p className="mt-0.5 text-sm text-muted">PR Heads can edit every entry on the club&apos;s People page.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {prHeads.length === 0 ? <span className="text-[13px] text-muted">No PR Heads yet.</span> : null}
            {prHeads.map((h) => (
              <Badge key={h} tone="accent">
                @{h}
                <button
                  type="button"
                  aria-label={`Remove @${h} as PR Head`}
                  className="ml-0.5 rounded-full hover:text-danger"
                  onClick={() => setPending({ kind: "prHead", login: h, action: "revoke" })}
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="GitHub username" htmlFor="pr-head-add" className="w-56">
              <Input id="pr-head-add" value={newHead} placeholder="username" onChange={(e) => setNewHead(e.target.value.replace(/^@/, "").trim())} />
            </Field>
            <Button size="sm" icon={Plus} disabled={!newHead} onClick={() => setPending({ kind: "prHead", login: newHead, action: "grant" })}>
              Add PR Head
            </Button>
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        title={pending?.action === "grant" ? "Give access?" : "Remove access?"}
        confirmLabel={pending?.action === "grant" ? "Give access" : "Remove access"}
        tone={pending?.action === "grant" ? "primary" : "danger"}
        loading={busy}
        onCancel={() => setPending(null)}
        onConfirm={run}
        message={<p>{confirmText}</p>}
      />
    </>
  );
}
