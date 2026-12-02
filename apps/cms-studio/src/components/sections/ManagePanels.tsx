"use client";

import { useState } from "react";
import { switchLabel } from "./sectionStatus";
import PinnedPostsEditor from "./PinnedPostsEditor";
import SectionPreview from "./SectionPreview";
import { menuPreview } from "./previewModel";
import { pinsChanged } from "./pinnedPosts";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { SECTION_TYPES, CONFIG_SECTION_TYPES, CLUB_SECTION_TYPES, validateSectionsConfig, VERTICAL_SECTION_TYPES, type SectionType, type ConfigSectionType } from "@coding-club/content-schema/sections";
import { GRANTABLE_SECTION_TYPES } from "@/lib/sections-auth";
import { Badge, Button, Card, IconButton, Input, PersonName, Select } from "@/components/ui";
import SortableList from "@/components/ui/SortableList";
import { moveItem } from "@/components/ui/sortableSteps";
import AddByUsername from "@/components/people/AddByUsername";
import PersonPicker from "@/components/people/PersonPicker";
import { orderPeople, type PickerPerson } from "@/components/people/pickerPeople";
import { usePeopleNames } from "@/lib/hooks/usePeople";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useConfirmed, useUnsavedGuard } from "@/lib/hooks/useStudioState";
import { scopeName } from "./sectionForms";
import { useReportDirty } from "./useReportDirty";
import { everyoneHas, hasAccess, setAccess, setPersonAccess, setSectionAccess, strayLogins } from "./accessGrid";
import { accessChanged, clubAccessChanged, clubAccessTypes, configSaveState, nextDraft, prHeadsChanged, stageLogin } from "./sectionsState";
export { accessChanged };

export interface ManagedVertical {
  vertical: string;
  editors: Record<string, string[]>;
  people: { login: string; role: string }[];
}

type ConfigType = ConfigSectionType;
/** A block the portal's own team built (apps/<portal>/custom-sections.json): on/off and order only; its content is code. */
export type CustomOption = { type: string; title: string };
const isCustom = (type: string) => type.startsWith("custom-");
const configLabel=(type:ConfigType,custom:CustomOption[]=[])=>type==="blogs"?"Blogs":isCustom(type)?`${custom.find(c=>c.type===type)?.title??type.slice(7).replaceAll("-"," ")} (built by the team)`:switchLabel(type);
/** Name of a section in the access lists. "people" is this vertical's team on the club People page. */
export const accessLabel=(type:string)=>type==="people"?"People page (our team)":SECTION_TYPES[type as SectionType]?.label??type;
interface Row {
  type: ConfigType;
  on: boolean;
  title: string;
  heading: string;
}

/**
 * The Club has no Blogs row: its sections are the club types only (owner decision 2026-12-01).
 * A vertical also gets one row per block its portal declares (data.custom); a saved custom entry the portal no longer
 * declares is dropped, so saving never keeps a dead nav link.
 */
export function rowsFrom(data: ConfigData, scope: string): Row[] {
  const custom = scope === "club" ? [] : data?.custom ?? [];
  const saved = (data?.sections ?? []).filter((s) => !isCustom(s.type) || custom.some((c) => c.type === s.type));
  const isClub = scope === "club";
  const listed = isClub || saved.some(s=>s.type==="blogs")?saved:[{type:"blogs" as const},...saved];
  const on: Row[] = listed.map((s) => ({ type: s.type, on: true, title: s.title ?? "", heading: s.heading ?? "" }));
  const all: ConfigType[] = [...(isClub ? (CLUB_SECTION_TYPES as ConfigType[]) : CONFIG_SECTION_TYPES), ...custom.map((c) => c.type as ConfigType)];
  const off: Row[] = all.filter((t) => !listed.some((s) => s.type === t)).map((type) => ({ type, on: false, title: "", heading: "" }));
  return [...on, ...off];
}

type ConfigData = { sections?: { type: ConfigType; title?: string; heading?: string }[]; custom?: CustomOption[]; pinnedPosts?: string[] } | null;

/** Whether the edited list shows something different from what is saved (no file = nothing switched on). */
export function configChanged(saved: ConfigData, next: { version?: number; sections: { type: string; title?: string; heading?: string }[]; pinnedPosts?: string[] }, scope?: string): boolean {
  if (scope === "club" && pinsChanged(saved?.pinnedPosts, next.pinnedPosts)) return true;
  const key = (list: { type: string; title?: string; heading?: string }[]) => JSON.stringify((scope==="club"||list.some(s=>s.type==="blogs")?list:[{type:"blogs"},...list]).map((s) => [s.type, s.title?.trim() || "", s.heading?.trim() || ""]));
  return key(saved?.sections ?? []) !== key(next.sections);
}

/** Which sections the vertical's portal shows, in what order, under what name. */
export function ConfigPanel({
  scope,
  data,
  submitting,
  requestOpen,
  settling,
  onSubmit,
  onDirtyChange,
}: {
  scope: string;
  data: ConfigData;
  submitting: boolean;
  /** A request that changes this list is already waiting to be published. */
  requestOpen: boolean;
  /** Just published: the saved list is being re-read, so don't offer another save yet. */
  settling: boolean;
  onSubmit: (data: unknown) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(data, scope));
  // Club only: blogs pinned first on the main page (kept in the same content/club/sections.json).
  const [pins, setPins] = useState<string[]>(() => data?.pinnedPosts ?? []);
  const [seenData, setSeenData] = useState(data);
  const [showErrors, setShowErrors] = useState(false);
  const custom = scope === "club" ? [] : data?.custom ?? [];
  // A custom block keeps its declared name unless the Head typed another one.
  const titleOf = (r: Row) => r.title.trim() || (isCustom(r.type) ? custom.find((c) => c.type === r.type)?.title ?? "" : "");
  const payload = { version: 1, sections: rows.filter((r) => r.on).map((r) => ({ type: r.type, ...(titleOf(r) ? { title: titleOf(r) } : {}), ...(r.heading.trim() ? { heading: r.heading.trim() } : {}) })), ...(scope === "club" && pins.length ? { pinnedPosts: pins } : {}) };
  const errors = validateSectionsConfig(payload, scope).errors;
  const changed = configChanged(data, payload, scope);
  // Fresh data from GitHub replaces the rows only when nothing was edited (never wipe unsaved rows).
  if (JSON.stringify(seenData?.sections ?? []) !== JSON.stringify(data?.sections ?? []) || pinsChanged(seenData?.pinnedPosts, data?.pinnedPosts)) {
    setSeenData(data);
    if (!configChanged(seenData, payload, scope)) {
      setRows(rowsFrom(data, scope));
      setPins(data?.pinnedPosts ?? []);
    }
  }
  const save = configSaveState({ changed, requestOpen, settling });
  useUnsavedGuard(save.dirty);
  useReportDirty(save.dirty, onDirtyChange);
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
          Tick a section to show it on the website. “Name in the menu” renames it in the website’s menu (and its heading); “Heading on the page” changes only the big heading above it. Choose which sections {scopeName(scope)}&apos;s website shows, and in what order. {scope === "club" ? "Turn sections on or off and move them in the list." : "Blogs are always shown, but can be moved within the list."}{custom.length ? " Rows marked \u201cbuilt by the team\u201d are features your team built into the website; you can switch them on or off and move them, and their content is changed in code." : ""}
        </p>
      </div>
      <SortableList
        className="space-y-2"
        items={rows}
        getId={(r) => r.type}
        label={(r) => configLabel(r.type, custom)}
        onMove={(from, to) => setRows((rs) => moveItem(rs, from, to))}
        renderItem={(r, i, handle) => (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2">
            {handle}
            <label className="flex min-w-36 flex-1 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={r.on} disabled={r.type==="blogs"} onChange={(e) => patch(i, { on: e.target.checked })} className="h-4 w-4" />
              {configLabel(r.type, custom)}
            </label>
            <Input
              aria-label={`Custom title for ${configLabel(r.type, custom)}`}
              placeholder="Name in the menu (optional)"
              maxLength={40}
              disabled={!r.on}
              className="w-48"
              value={r.title}
              onChange={(e) => patch(i, { title: e.target.value })}
            />
            <Input aria-label={`Section heading for ${configLabel(r.type, custom)}`} placeholder="Heading on the page (optional)" maxLength={80} disabled={!r.on} className="w-48" value={r.heading} onChange={(e) => patch(i, { heading: e.target.value })}/>
            <IconButton icon={ArrowUp} size="sm" label={`Move ${configLabel(r.type, custom)} up`} disabled={i === 0} onClick={() => move(i, -1)} />
            <IconButton icon={ArrowDown} size="sm" label={`Move ${configLabel(r.type, custom)} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
          </div>
        )}
      />

      <SectionPreview model={menuPreview(scope, payload.sections, custom.map((c) => c.type))} label={scope === "club" ? "the main site's menu" : "your site's menu"} height={150} />

      {scope === "club" ? <PinnedPostsEditor pins={pins} onChange={setPins} /> : null}

      {showErrors && errors.length ? (
        <ul className="list-disc rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center justify-end gap-3">
        {save.hint ? <span className={`text-[13px] font-semibold ${save.dirty ? "text-warning" : "text-muted"}`}>{save.hint}</span> : null}
        <Button
          variant="primary"
          loading={submitting}
          disabled={save.disabled}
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

async function postEditors(body: Record<string, unknown>) {
  const { ok, data } = await readApiJson(
    await fetch("/api/sections/editors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  );
  if (!ok) throw new Error(data.error || "Couldn't save access");
  return data as { message?: string; sectionEditors?: Record<string, Record<string, string[]>> };
}

/** People by sections: one checkbox per person and section. It edits the same draft as the list view. */
function AccessGrid({ people, draft, onChange }: { people: { login: string; role: string }[]; draft: Record<string, string[]>; onChange: (next: Record<string, string[]>) => void }) {
  const types = GRANTABLE_SECTION_TYPES as readonly string[];
  const stray = strayLogins(draft, types, people);
  const rows = [...people.map((p) => ({ login: p.login, role: p.role })), ...stray.map((login) => ({ login, role: "no longer listed" }))];
  const logins = rows.map((r) => r.login);
  if (rows.length === 0) return <p className="text-sm text-muted">There are no Members or Deputies in this vertical yet.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-max text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-2 text-left">
            <th scope="col" className="px-3 py-2 font-semibold">
              Person
            </th>
            {types.map((t) => (
              <th key={t} scope="col" className="px-3 py-2 text-center font-semibold">
                <label className="flex flex-col items-center gap-1">
                  {accessLabel(t)}
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    aria-label={`Give everyone access to ${accessLabel(t)}`}
                    checked={everyoneHas(draft, t, logins)}
                    onChange={(e) => onChange(setSectionAccess(draft, t, logins, e.target.checked))}
                  />
                </label>
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-center font-semibold">
              All
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.login} className="border-b border-border last:border-0">
              <th scope="row" className="px-3 py-2 text-left font-medium">
                <span className="flex items-center gap-2">
                  <PersonName login={r.login} />
                  <span className="text-[12px] font-normal text-muted">({r.role})</span>
                </span>
              </th>
              {types.map((t) => (
                <td key={t} className="px-3 py-2 text-center">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    aria-label={`@${r.login} can edit ${accessLabel(t)}`}
                    checked={hasAccess(draft, t, r.login)}
                    onChange={(e) => onChange(setAccess(draft, t, r.login, e.target.checked))}
                  />
                </td>
              ))}
              <td className="px-3 py-2 text-center">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  aria-label={`@${r.login} can edit every section`}
                  checked={types.every((t) => hasAccess(draft, t, r.login))}
                  onChange={(e) => onChange(setPersonAccess(draft, types, r.login, e.target.checked))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Who may edit which section of a vertical, and (for Superadmins) the PR Heads.
 * Owner request (2026-11-29): no popups. Add and remove change the list on screen; "Save access" stores it on GitHub.
 */
export function AccessPanel({
  managed,
  onChanged,
  onDirtyChange,
}: {
  managed: ManagedVertical;
  onChanged: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"list" | "grid">("grid"); // owner, 2026-12-03: the grid of people is the default
  // What the last save returned; shown until the (possibly lagging) re-read from GitHub catches up.
  const fromServer = managed.editors || {};
  const [saved, setConfirmed] = useConfirmed(fromServer, managed.vertical, (a, b) => !accessChanged(a, b));
  const savedKey = `${managed.vertical}|${JSON.stringify(saved)}`;
  const [draft, setDraft] = useState<Record<string, string[]>>(saved);
  const [seen, setSeen] = useState({ key: savedKey, vertical: managed.vertical, saved });
  // Fresh data (another vertical, or a re-read after a save): follow it, but never wipe unsaved edits.
  if (savedKey !== seen.key) {
    setSeen({ key: savedKey, vertical: managed.vertical, saved });
    setDraft(nextDraft({ draft, previousSaved: seen.saved, saved, sameVertical: seen.vertical === managed.vertical }));
  }
  const dirty = accessChanged(saved, draft);
  useUnsavedGuard(dirty);
  useReportDirty(dirty, onDirtyChange);

  const saveAccess = async () => {
    setBusy(true);
    try {
      const data = await postEditors({ vertical: managed.vertical, action: "set", editors: draft });
      setConfirmed(data.sectionEditors?.[managed.vertical] ?? {});
      if (data.message === "No change.") toast.info("Nothing to save.");
      else {
        toast.success("Access saved.");
        onChanged();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save access");
    } finally {
      setBusy(false);
    }
  };

  return (
        <Card className="space-y-3">
          <div>
            <h3 className="text-base font-bold">Who can edit what</h3>
            <p className="mt-0.5 text-sm text-muted">
              Give Members and Deputies of {scopeName(managed.vertical)} access to a section, then press Save access.
            </p>
          </div>
          <div className="flex gap-2" role="group" aria-label="How to show access">
            <Button size="sm" aria-pressed={view === "list"} variant={view === "list" ? "primary" : "secondary"} onClick={() => setView("list")}>
              List by section
            </Button>
            <Button size="sm" aria-pressed={view === "grid"} variant={view === "grid" ? "primary" : "secondary"} onClick={() => setView("grid")}>
              Grid of people
            </Button>
          </div>
          {view === "grid" ? (
            <AccessGrid people={managed.people} draft={draft} onChange={setDraft} />
          ) : (
          <ul className="space-y-3">
            {GRANTABLE_SECTION_TYPES.map((t) => {
              const granted = draft[t] || [];
              const options = managed.people.filter((p) => !granted.some((g) => g.toLowerCase() === p.login.toLowerCase()));
              return (
                <li key={t} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-semibold">{accessLabel(t)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {granted.length === 0 ? <span className="text-[13px] text-muted">Only Heads and Superadmins so far.</span> : null}
                    {granted.map((g) => (
                      <Badge key={g} tone="accent">
                        <PersonName login={g} size={18} />
                        <button
                          type="button"
                          aria-label={`Remove @${g} from ${accessLabel(t)}`}
                          className="ml-0.5 rounded-full hover:text-danger"
                          onClick={() => setDraft((d) => ({ ...d, [t]: (d[t] || []).filter((x) => x !== g) }))}
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-2">
                    <PersonPicker
                      label={`Add someone to ${accessLabel(t)}`}
                      people={orderPeople(options.map((p) => ({ ...p, vertical: managed.vertical })))}
                      verticalName={scopeName}
                      onPick={(login) => setDraft((d) => ({ ...d, [t]: [...(d[t] || []), login] }))}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
            {dirty ? <span className="text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
            {dirty ? (
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => setDraft(saved)}>
                Undo
              </Button>
            ) : null}
            <Button variant="primary" disabled={!dirty} loading={busy} onClick={() => void saveAccess()}>
              Save access
            </Button>
          </div>
        </Card>
  );
}

/**
 * The PR Heads (Superadmin only). Same staged pattern as access: Add and the cross stage a change on screen,
 * "Save PR Heads" stores the whole list in one commit, Undo goes back to what is stored.
 */
export function PrHeadsPanel({
  prHeads,
  onChanged,
  onDirtyChange,
}: {
  prHeads: string[];
  onChanged: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [saved, setConfirmed] = useConfirmed(prHeads);
  const savedKey = JSON.stringify(saved);
  const [draft, setDraft] = useState<string[]>(saved);
  const [seen, setSeen] = useState({ key: savedKey, saved });
  if (savedKey !== seen.key) {
    setSeen({ key: savedKey, saved });
    const next = nextDraft({ draft: { heads: draft }, previousSaved: { heads: seen.saved }, saved: { heads: saved }, sameVertical: true });
    setDraft(next.heads ?? []);
  }
  const dirty = prHeadsChanged(saved, draft);
  useUnsavedGuard(dirty);
  useReportDirty(dirty, onDirtyChange);

  const stage = (login: string) => {
    const r = stageLogin(draft, login);
    if (r.problem) return toast.info(r.problem);
    setDraft(r.list);
  };

  const save = async () => {
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections/editors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set", prHeads: draft }) })
      );
      if (!ok) throw new Error(data.error || "Couldn't save PR Heads");
      const stored = Array.isArray(data.prHeads) ? (data.prHeads as string[]) : draft;
      setConfirmed(stored);
      if (data.message === "No change.") toast.info("Nothing to save.");
      else {
        toast.success("PR Heads saved.");
        onChanged();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save PR Heads");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div>
        <h3 className="text-base font-bold">PR Heads</h3>
        <p className="mt-0.5 text-sm text-muted">PR Heads can edit every entry on the club&apos;s People page. Add or remove people, then press Save PR Heads.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {draft.length === 0 ? <span className="text-[13px] text-muted">No PR Heads yet.</span> : null}
        {draft.map((h) => (
          <Badge key={h} tone="accent">
            <PersonName login={h} size={18} />
            <button
              type="button"
              aria-label={`Remove @${h} as PR Head`}
              className="ml-0.5 rounded-full hover:text-danger"
              disabled={busy}
              onClick={() => setDraft((d) => d.filter((x) => x !== h))}
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </Badge>
        ))}
      </div>
      <AddByUsername
        id="pr-head-add"
        busy={busy}
        problem={(login) => (draft.some((x) => x.toLowerCase() === login.toLowerCase()) ? `@${login} is already in the list.` : null)}
        onAdd={stage}
      />
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
        {dirty ? <span className="text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        {dirty ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => setDraft(saved)}>
            Undo
          </Button>
        ) : null}
        <Button variant="primary" disabled={!dirty} loading={busy} onClick={() => void save()}>
          Save PR Heads
        </Button>
      </div>
    </Card>
  );
}

/**
 * Club access (Superadmin only): who may edit each club section besides Office Bearers. Same staged pattern as
 * access: changes stay on screen until "Save club access" stores the whole set in one commit.
 */
export function ClubAccessPanel({
  grants,
  people = [],
  onChanged,
  onDirtyChange,
}: {
  grants: Record<string, string[]>;
  /** Everyone the picker offers (Heads, Deputies, Members, PR Heads), in order. */
  people?: PickerPerson[];
  onChanged: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [saved, setConfirmed] = useConfirmed(grants, "club", (a, b) => !clubAccessChanged(a, b));
  const savedKey = JSON.stringify(saved);
  const [draft, setDraft] = useState<Record<string, string[]>>(saved);
  const [seen, setSeen] = useState({ key: savedKey, saved });
  if (savedKey !== seen.key) {
    setSeen({ key: savedKey, saved });
    setDraft(nextDraft({ draft, previousSaved: seen.saved, saved, sameVertical: true }));
  }
  const dirty = clubAccessChanged(saved, draft);
  useUnsavedGuard(dirty);
  useReportDirty(dirty, onDirtyChange);

  const stage = (type: string, login: string) => {
    const r = stageLogin(draft[type] || [], login);
    if (r.problem) return toast.info(r.problem);
    setDraft((d) => ({ ...d, [type]: r.list }));
  };

  const save = async () => {
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections/editors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set", clubGrants: draft }) })
      );
      if (!ok) throw new Error(data.error || "Could not save club access");
      setConfirmed((data.clubGrants as Record<string, string[]> | undefined) ?? draft);
      if (data.message === "No change.") toast.info("Nothing to save.");
      else {
        toast.success("Club access saved.");
        onChanged();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save club access");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div>
        <h3 className="text-base font-bold">Club access</h3>
        <p className="mt-0.5 text-sm text-muted">
          Office Bearers can already edit every club section except People. Give anyone else access to one club section, then press Save club access.
        </p>
      </div>
      <ul className="space-y-3">
        {clubAccessTypes().map((t) => (
          <li key={t} className="rounded-lg border border-border p-3">
            <p className="text-sm font-semibold">{accessLabel(t)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {(draft[t] || []).length === 0 ? <span className="text-[13px] text-muted">Only Superadmins and Office Bearers so far.</span> : null}
              {(draft[t] || []).map((g) => (
                <Badge key={g} tone="accent">
                  <PersonName login={g} size={18} />
                  <button
                    type="button"
                    aria-label={`Remove @${g} from ${accessLabel(t)}`}
                    className="ml-0.5 rounded-full hover:text-danger"
                    disabled={busy}
                    onClick={() => setDraft((d) => ({ ...d, [t]: (d[t] || []).filter((x) => x !== g) }))}
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="mt-2 space-y-3">
              <PersonPicker
                label={`Add someone to ${accessLabel(t)}`}
                people={people.filter((p) => !(draft[t] || []).some((x) => x.toLowerCase() === p.login.toLowerCase()))}
                verticalName={scopeName}
                disabled={busy}
                onPick={(login) => stage(t, login)}
              />
              <AddByUsername
                id={`club-access-${t}`}
                label="Or add any GitHub username"
                busy={busy}
                problem={(login) => ((draft[t] || []).some((x) => x.toLowerCase() === login.toLowerCase()) ? `@${login} is already in the list.` : null)}
                onAdd={(login) => stage(t, login)}
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
        {dirty ? <span className="text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        {dirty ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => setDraft(saved)}>
            Undo
          </Button>
        ) : null}
        <Button variant="primary" disabled={!dirty} loading={busy} onClick={() => void save()}>
          Save club access
        </Button>
      </div>
    </Card>
  );
}
