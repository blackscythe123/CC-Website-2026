"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { reconcileRequests, type PendingRequestChanges } from "@/components/sections/reconcile";
import { LayoutGrid, Pencil, Plus, Trash2 } from "lucide-react";
import { CLUB_TEAMS, PEOPLE_TEAMS, SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { Button, Card, ConfirmDialog, EmptyState, Select, Skeleton } from "@/components/ui";
import { NoArticles } from "@/components/illustrations";
import ItemEditor, { type ItemSubmit } from "@/components/sections/ItemEditor";
import LeaderboardEditor from "@/components/sections/LeaderboardEditor";
import RoadmapEditor from "@/components/sections/RoadmapEditor";
import { AccessPanel, ConfigPanel, type ManagedVertical } from "@/components/sections/ManagePanels";
import RequestsList, { type SectionRequest } from "@/components/sections/RequestsList";
import { itemSubtitle, itemTitle, scopeName, teamName, TYPE_FORMS } from "@/components/sections/sectionForms";

interface Target {
  scope: string;
  types: SectionType[];
  manage: boolean;
}
interface Overview {
  login: string;
  superadmin: boolean;
  targets: Target[];
  managed: ManagedVertical[];
  prHeads?: string[];
  /** People teams this user may edit (from the server). */
  peopleTeams: string[];
  requests: SectionRequest[];
}
interface Item {
  slug: string;
  frontmatter: Record<string, unknown>;
  body: string;
}
type EditorState =
  | { kind: "item"; mode: "create" | "edit"; initial?: Item }
  | { kind: "json" };

const typeLabel = (t: SectionType) => SECTION_TYPES[t].label;

/**
 * Sections: Heads (and anyone they give access to) manage the portal sections that are driven from the CMS.
 * Every save opens a request; "Publish" merges it once the site checks are green.
 */
export default function SectionsPage() {
  const toast = useToast();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [scope, setScope] = useState("");
  const [type, setType] = useState<SectionType | "">("");
  const [team, setTeam] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [highlight, setHighlight] = useState<number | null>(null);
  // What this screen just did, applied over GitHub's lagging list of open requests (see reconcile.ts).
  const [pending, setPending] = useState<PendingRequestChanges>({ added: [], closed: [] });

  const [content, setContent] = useState<unknown>(undefined); // undefined = loading
  const [config, setConfig] = useState<unknown>(undefined);
  const [opening, setOpening] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const { ok, data } = await readApiJson(await fetch("/api/sections"));
      if (!ok) throw new Error(data.error || "Couldn't load sections");
      setOverview(data as unknown as Overview);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load sections");
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const targets = overview?.targets ?? [];
  const target = targets.find((t) => t.scope === scope);
  useEffect(() => {
    if (targets.length && !targets.some((t) => t.scope === scope)) setScope(targets[0].scope);
  }, [targets, scope]);
  useEffect(() => {
    if (target && !(type && target.types.includes(type as SectionType))) setType(target.types[0] ?? "");
  }, [target, type]);

  // Teams the user may edit People for: everything for Superadmins/PR Heads, else their own vertical(s).
  const teams = useMemo(() => {
    if (!overview) return [];
    return overview.peopleTeams || [];
  }, [overview]);
  useEffect(() => {
    if (scope === "club" && type === "people" && !teams.includes(team)) setTeam(teams[0] ?? "");
  }, [scope, type, teams, team]);

  const def = type ? SECTION_TYPES[type] : null;
  const needsTeam = type === "people";

  const loadContent = useCallback(async () => {
    if (!scope || !type || (needsTeam && !team)) return;
    setContent(undefined);
    try {
      const qs = new URLSearchParams({ scope, type });
      if (needsTeam) qs.set("team", team);
      const { ok, data } = await readApiJson(await fetch(`/api/sections/content?${qs}`));
      if (!ok) throw new Error(data.error || "Couldn't load this section");
      setContent(data.data ?? null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load this section");
      setContent(null);
    }
  }, [scope, type, team, needsTeam, toast]);
  useEffect(() => {
    setEditor(null);
    void loadContent();
  }, [loadContent]);

  const loadConfig = useCallback(async () => {
    if (!scope || scope === "club" || !target?.manage) return;
    setConfig(undefined);
    try {
      const { ok, data } = await readApiJson(await fetch(`/api/sections/content?scope=${encodeURIComponent(scope)}&type=sections`));
      if (!ok) throw new Error(data.error || "Couldn't load which sections are shown");
      setConfig(data.data ?? null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load which sections are shown");
      setConfig(null);
    }
  }, [scope, target?.manage, toast]);
  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  /** Send one change; on success show the new request at the top. */
  const send = async (change: unknown, images?: ItemSubmit["images"]): Promise<boolean> => {
    setSubmitting(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ change, images: images?.length ? images : undefined }),
        })
      );
      if (!ok) throw new Error(data.error || "Couldn't save this change");
      toast.success("Saved as a request. It can be published once the site checks pass (about 2 minutes).");
      setHighlight(data.pullNumber);
      if (data.request) setPending((p) => ({ ...p, added: [data.request as unknown as SectionRequest, ...p.added] }));
      setEditor(null);
      await loadOverview();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save this change");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const tgt = () => ({ scope, type: type as SectionType, ...(needsTeam ? { team } : {}) });

  const submitItem = (s: ItemSubmit) =>
    send({ target: tgt(), mode: "save", slug: s.slug, frontmatter: s.frontmatter, body: s.body, create: editor?.kind === "item" && editor.mode === "create" }, s.images);

  const removeItem = async () => {
    if (!removing) return;
    setBusy(true);
    const ok = await send({ target: tgt(), mode: "delete", slug: removing.slug });
    setBusy(false);
    if (ok) setRemoving(null);
  };

  const startEdit = async (item: Item) => {
    setOpening(item.slug);
    setEditor({ kind: "item", mode: "edit", initial: item });
    setOpening(null);
  };

  if (loadError && !overview) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState
          illustration={NoArticles}
          title="Couldn't load sections"
          body={loadError}
          action={
            <Button size="sm" onClick={() => void loadOverview()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  if (!overview) {
    return (
      <div className="mx-auto max-w-4xl space-y-3 px-4 py-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (targets.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
        <EmptyState
          illustration={NoArticles}
          title="You don't have access to any sections yet"
          body="Ask your vertical's Head to give you access to a section."
        />
        {reconcileRequests(overview.requests, pending).length ? (
          <RequestsList requests={reconcileRequests(overview.requests, pending)} highlight={highlight} onChanged={(closed) => { setPending((p) => ({ ...p, closed: [...p.closed, closed] })); void loadOverview(); }} onRefresh={() => void loadOverview()} refreshing={refreshing} />
        ) : null}
      </div>
    );
  }

  const managed = overview.managed.find((m) => m.vertical === scope) ?? null;
  const list = Array.isArray(content) ? (content as Item[]) : null;
  const form = type ? TYPE_FORMS[type] : undefined;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="min-w-0">
        <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Sections</h1>
        <p className="mt-1 text-sm text-muted">
          The parts of your portal that you manage here: events, projects, leaderboards and more. Every save becomes a request, and you publish it once the site checks pass.
        </p>
      </header>

      <RequestsList
        requests={reconcileRequests(overview.requests, pending)}
        highlight={highlight}
        onChanged={(closed) => {
          setPending((p) => ({ ...p, closed: [...p.closed, closed] }));
          setHighlight(null);
          void loadOverview();
          void loadContent();
        }}
        onRefresh={() => void loadOverview()}
        refreshing={refreshing}
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="sections-scope" className="sr-only">
          Which part of the club
        </label>
        <Select id="sections-scope" value={scope} onChange={(e) => setScope(e.target.value)} className="sm:w-64">
          {targets.map((t) => (
            <option key={t.scope} value={t.scope}>
              {scopeName(t.scope)}
            </option>
          ))}
        </Select>
      </div>

      {target?.manage && scope !== "club" ? (
        <div className="mt-5 space-y-4">
          {config === undefined ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <ConfigPanel
              key={`${scope}-${JSON.stringify(config)}`}
              scope={scope}
              data={config as never}
              submitting={submitting}
              onSubmit={(data) => void send({ target: { scope, type: "sections" }, mode: "config", data })}
            />
          )}
          <AccessPanel managed={managed} prHeads={undefined} onChanged={() => void loadOverview()} />
        </div>
      ) : null}
      {overview.superadmin && overview.prHeads ? (
        <div className="mt-4">
          <AccessPanel managed={null} prHeads={overview.prHeads} onChanged={() => void loadOverview()} />
        </div>
      ) : null}

      <section className="mt-6" aria-labelledby="sections-content">
        <h2 id="sections-content" className="text-[13px] font-bold uppercase tracking-wide text-muted">
          Edit content
        </h2>
        <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Section">
          {(target?.types ?? []).map((t) => (
            <Button key={t} size="sm" variant={t === type ? "primary" : "secondary"} role="tab" aria-selected={t === type} onClick={() => setType(t)}>
              {typeLabel(t)}
            </Button>
          ))}
        </div>

        {type && def ? (
          <div className="mt-4 space-y-3">
            {needsTeam ? (
              <div>
                <label htmlFor="sections-team" className="mb-1.5 block text-[13px] font-semibold">
                  Which team
                </label>
                <Select id="sections-team" value={team} onChange={(e) => setTeam(e.target.value)} className="sm:w-64">
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {CLUB_TEAMS.includes(t) ? teamName(t) : scopeName(t)}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            {content === undefined ? (
              <>
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </>
            ) : def.kind === "json" ? (
              editor?.kind === "json" ? (
                <Card>
                  <h3 className="mb-3 text-lg font-bold">
                    {typeLabel(type)} · {scopeName(scope)}
                  </h3>
                  {type === "leaderboard" ? (
                    <LeaderboardEditor
                      initial={content as never}
                      submitting={submitting}
                      onSubmit={(data) => void send({ target: tgt(), mode: "json", data })}
                      onCancel={() => setEditor(null)}
                    />
                  ) : (
                    <RoadmapEditor
                      initial={content as never}
                      submitting={submitting}
                      onSubmit={(data) => void send({ target: tgt(), mode: "json", data })}
                      onCancel={() => setEditor(null)}
                    />
                  )}
                </Card>
              ) : (
                <Card className="flex flex-wrap items-center gap-3">
                  <LayoutGrid className="h-4 w-4 text-muted" aria-hidden />
                  <p className="min-w-0 flex-1 text-sm">
                    {content ? `The ${typeLabel(type).toLowerCase()} for ${scopeName(scope)} is published.` : `No ${typeLabel(type).toLowerCase()} yet for ${scopeName(scope)}.`}
                  </p>
                  <Button size="sm" variant="primary" icon={Pencil} onClick={() => setEditor({ kind: "json" })}>
                    {content ? "Edit" : "Create"}
                  </Button>
                </Card>
              )
            ) : editor?.kind === "item" && form ? (
              <Card>
                <h3 className="mb-3 text-lg font-bold">
                  {editor.mode === "edit" ? `Edit ${form.noun}` : `New ${form.noun}`} · {scopeName(scope)}
                  {needsTeam ? ` · ${CLUB_TEAMS.includes(team) ? teamName(team) : scopeName(team)}` : ""}
                </h3>
                <ItemEditor
                  key={`${scope}/${type}/${team}/${editor.initial?.slug ?? "new"}`}
                  type={type}
                  scope={scope}
                  mode={editor.mode}
                  initial={editor.initial}
                  submitting={submitting}
                  onSubmit={(s) => void submitItem(s)}
                  onCancel={() => setEditor(null)}
                />
              </Card>
            ) : (
              <>
                <div className="flex justify-end">
                  <Button size="sm" variant="primary" icon={Plus} disabled={needsTeam && !team} onClick={() => setEditor({ kind: "item", mode: "create" })}>
                    Add {form?.noun ?? "item"}
                  </Button>
                </div>
                {list && list.length === 0 ? (
                  <EmptyState illustration={NoArticles} title={`No ${typeLabel(type).toLowerCase()} yet`} body="Add the first one with the button above." />
                ) : (
                  (list ?? []).map((item) => (
                    <Card key={item.slug} className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{itemTitle(type, item.frontmatter, item.slug)}</p>
                        <p className="truncate text-[13px] text-muted">{itemSubtitle(type, item.frontmatter) || item.slug}</p>
                      </div>
                      <Button size="sm" icon={Pencil} loading={opening === item.slug} onClick={() => void startEdit(item)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRemoving(item)}>
                        Remove
                      </Button>
                    </Card>
                  ))
                )}
              </>
            )}
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={removing !== null}
        title={`Remove “${removing && type ? itemTitle(type, removing.frontmatter, removing.slug) : ""}”?`}
        confirmLabel="Request removal"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={removeItem}
        message={<p>This saves a removal request. It stays on the website until you publish the request.</p>}
      />
    </div>
  );
}
