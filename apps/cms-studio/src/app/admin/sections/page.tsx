"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reconcileRequests, type PendingRequestChanges } from "@/components/sections/reconcile";
import { sectionPreview, type PreviewItem } from "@/components/sections/previewModel";
import { ArrowDown, ArrowUp, LayoutGrid, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { CLUB_TEAMS, PEOPLE_TEAMS, SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useUnsavedGuard, withQueryParam } from "@/lib/hooks/useStudioState";
import { Badge, Button, Card, ConfirmDialog, EmptyState, IconButton, Select, Skeleton } from "@/components/ui";
import SortableList from "@/components/ui/SortableList";
import { NoArticles } from "@/components/illustrations";
import ItemEditor, { type ItemSubmit } from "@/components/sections/ItemEditor";
import LeaderboardEditor from "@/components/sections/LeaderboardEditor";
import QuestionsEditor from "@/components/sections/QuestionsEditor";
import AboutEditor from "@/components/sections/AboutEditor";
import SectionStatusLine from "@/components/sections/SectionStatusLine";
import { MAIN_PORTAL_URL, getVertical } from "@/lib/verticals";
import RoadmapEditor from "@/components/sections/RoadmapEditor";
import { isOrdered, nextOrder, planMove, sortForPortal, stageOrders, type OrderEntry } from "@/components/sections/reorder";
import PendingChanges from "@/components/sections/PendingChanges";
import { itemFingerprint } from "@/lib/itemFingerprint";
import {
  parseTray,
  pruneTrays,
  serializeTray,
  shownItems,
  staleChanges,
  stageKey,
  stageRemove,
  stageSave,
  stagedFor,
  switchNeedsTrayNotice,
  toRequestChanges,
  trayProblem,
  trayStorageKey,
  trayTeams,
  unstage,
  type PublishedFingerprints,
  type StagedChange,
  type Tray,
} from "@/components/sections/tray";
import { AccessPanel, ClubAccessPanel, ConfigPanel, PrHeadsPanel, type ManagedVertical } from "@/components/sections/ManagePanels";
import type { PickerPerson } from "@/components/people/pickerPeople";
import {
  addressReadyToSync,
  choiceFromSearch,
  contentKey,
  hasOpenConfigRequest,
  PUBLISH_REREAD_DELAYS_MS,
  scopeFromSearch,
  switchLosesWork,
} from "@/components/sections/sectionsState";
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
  /** Superadmins only: Office Bearers and the per-section club grants. */
  officeBearers?: string[];
  clubGrants?: Record<string, string[]>;
  /** Superadmins only: everyone a club section can be given to, Heads first. */
  clubPeople?: PickerPerson[];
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
  | { kind: "item"; mode: "create" | "edit"; initial?: Item; initialImages?: StagedChange["images"] }
  | { kind: "json" };

const typeLabel = (t: SectionType) => SECTION_TYPES[t].label;
/** The website a scope's sections show on (from content/club/portals.json). */
const siteName = (scope: string) => (scope === "club" ? new URL(MAIN_PORTAL_URL).host : getVertical(scope)?.domain || "the website");
/** The switched-on list from sections.json; undefined while loading or unreadable (the status line stays quiet). */
const configSections = (config: unknown): { type: string }[] | undefined =>
  config === undefined ? undefined : config === null ? [] : Array.isArray((config as { sections?: unknown }).sections) ? ((config as { sections: { type: string }[] }).sections) : [];
const fingerprintsOf = (items: Item[]): Record<string, string> => Object.fromEntries(items.map((i) => [i.slug, itemFingerprint(i.frontmatter, i.body)]));

/**
 * Sections: Heads (and anyone they give access to) manage the portal sections that are driven from the CMS.
 * Items are staged in a "Pending changes" tray and saved together as one request; "Publish" merges a request
 * once the site checks are green.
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
  const [configFailed, setConfigFailed] = useState(false);
  // Staged item changes for the current section (people: across teams), kept on this device per section.
  const [trayState, setTrayState] = useState<{ key: string; items: Tray }>({ key: "", items: [] });
  const [contentFor, setContentFor] = useState("");
  // Unsaved work, reported by the editor and the panels, so nothing is thrown away without asking.
  const [editorDirty, setEditorDirty] = useState(false);
  const [configDirty, setConfigDirty] = useState(false);
  const [accessDirty, setAccessDirty] = useState(false);
  const [prDirty, setPrDirty] = useState(false);
  const [discardAsk, setDiscardAsk] = useState<{ apply: () => void; keep?: boolean } | null>(null);
  // Just published: the lists are re-read again a few seconds later because GitHub and the site lag behind.
  const [settling, setSettling] = useState(false);
  const rereadTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const reread = useRef<() => void>(() => {});
  const trayKey = overview && scope && type ? trayStorageKey(overview.login, scope, type) : "";
  const tray: Tray = trayState.key === trayKey ? trayState.items : [];
  const setTray = (fn: (t: Tray) => Tray) => setTrayState((s) => ({ key: trayKey, items: fn(s.key === trayKey ? s.items : []) }));
  useUnsavedGuard(editorDirty || configDirty || accessDirty || prDirty || tray.length > 0);
  useEffect(() => () => rereadTimers.current.forEach(clearTimeout), []);
  const locked = submitting;
  // Kept in a ref so a new toast or re-render can never re-run the loads (and close an open editor).
  const toastRef = useRef(toast);
  toastRef.current = toast;
  // Load this section's tray when the section changes; write it back whenever it changes.
  useEffect(() => {
    if (!trayKey) return;
    let items: Tray = [];
    try {
      items = parseTray(window.localStorage.getItem(trayKey));
    } catch {
      // storage unavailable: start empty
    }
    setTrayState({ key: trayKey, items });
  }, [trayKey]);
  const storageWarned = useRef(false);
  useEffect(() => {
    if (!trayState.key) return;
    try {
      if (trayState.items.length === 0) window.localStorage.removeItem(trayState.key);
      else window.localStorage.setItem(trayState.key, serializeTray(trayState.items));
    } catch {
      if (!storageWarned.current) {
        storageWarned.current = true;
        toastRef.current.info("Your pending changes can't be kept on this device if you refresh. Save them before you leave.");
      }
    }
  }, [trayState]);
  // Forget stored trays for sections this person can no longer edit.
  useEffect(() => {
    if (!overview) return;
    try {
      pruneTrays(window.localStorage, overview.login, overview.targets.map((t) => t.scope));
    } catch {
      // storage unavailable
    }
  }, [overview]);
  const closeEditor = () => {
    setEditor(null);
    setEditorDirty(false);
  };
  /** Run `apply`, but first ask when it would throw away unsaved work. */
  const guarded = (kind: "scope" | "type" | "team" | "cancel", apply: () => void) => {
    if (switchLosesWork(kind, { editor: editorDirty, config: configDirty, access: accessDirty })) setDiscardAsk({ apply });
    else if (switchNeedsTrayNotice(kind, tray.length)) setDiscardAsk({ apply, keep: true });
    else apply();
  };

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
    if (!targets.length || targets.some((t) => t.scope === scope)) return;
    // First load (or a vertical the user can no longer edit): take it from the address, else the first one.
    setScope(scopeFromSearch(window.location.search, targets.map((t) => t.scope)));
  }, [targets, scope]);
  useEffect(() => {
    if (target && !(type && target.types.includes(type as SectionType))) setType(choiceFromSearch(window.location.search, "type", target.types) as SectionType | "");
  }, [target, type]);

  // Teams the user may edit People for: everything for Superadmins/PR Heads, else their own vertical(s).
  const teams = useMemo(() => {
    if (!overview) return [];
    return overview.peopleTeams || [];
  }, [overview]);
  useEffect(() => {
    if (scope === "club" && type === "people" && !teams.includes(team)) setTeam(choiceFromSearch(window.location.search, "team", teams));
  }, [scope, type, teams, team]);

  const def = type ? SECTION_TYPES[type] : null;
  const needsTeam = type === "people";

  // Where you are lives in the address (?scope=&type=&team=), so a refresh or a shared link keeps it.
  useEffect(() => {
    // Only once everything has been restored from the address; until then the address is the source of truth.
    if (!addressReadyToSync(scope, type, team, needsTeam)) return;
    const step = (href: string, key: string, value: string) => window.location.origin + withQueryParam(href, key, value);
    let next = step(window.location.href, "scope", scope);
    next = step(next, "type", type);
    next = step(next, "team", needsTeam ? team : "");
    if (next !== window.location.href) window.history.replaceState(window.history.state, "", next);
  }, [scope, type, team, needsTeam]);

  const ckey = contentKey(scope, type, team, needsTeam);
  const loadContent = useCallback(async (silent = false) => {
    if (!scope || !type || (needsTeam && !team)) return;
    if (!silent) {
      setContent(undefined);
      setContentFor("");
    }
    try {
      const qs = new URLSearchParams({ scope, type });
      if (needsTeam) qs.set("team", team);
      const { ok, data } = await readApiJson(await fetch(`/api/sections/content?${qs}`));
      if (!ok) throw new Error(data.error || "Couldn't load this section");
      setContent(data.data ?? null);
      setContentFor(`${scope}/${type}/${needsTeam ? team : ""}`);
    } catch (err) {
      toastRef.current.error(err instanceof Error ? err.message : "Couldn't load this section");
      if (!silent) setContent(null);
    }
  }, [scope, type, team, needsTeam]);
  useEffect(() => {
    setEditor(null);
    setEditorDirty(false);
    void loadContent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ckey]);

  const manage = !!target?.manage;
  const loadConfig = useCallback(async (silent = false) => {
    // Read for every editor (not only Heads): each section form says whether it is shown (sections.json is public).
    if (!scope) return;
    if (!silent) setConfig(undefined);
    try {
      const { ok, data } = await readApiJson(await fetch(`/api/sections/content?scope=${encodeURIComponent(scope)}&type=sections`));
      if (!ok) throw new Error(data.error || "Couldn't load which sections are shown");
      setConfig(data.data ?? null);
      setConfigFailed(false);
    } catch (err) {
      toastRef.current.error(err instanceof Error ? err.message : "Couldn't load which sections are shown");
      if (!silent) setConfig(null);
      setConfigFailed(true);
    }
  }, [scope]);
  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);
  reread.current = () => {
    void loadOverview();
    void loadContent(true);
    void loadConfig(true);
  };
  /** A request was published: show it now, then look again a few seconds later when GitHub has caught up. */
  const afterPublish = () => {
    rereadTimers.current.forEach(clearTimeout);
    setSettling(true);
    reread.current();
    rereadTimers.current = PUBLISH_REREAD_DELAYS_MS.map((ms, i) =>
      setTimeout(() => {
        reread.current();
        if (i === PUBLISH_REREAD_DELAYS_MS.length - 1) setSettling(false);
      }, ms)
    );
  };

  /** Send one request; on success show it at the top. */
  const sendBody = async (payload: Record<string, unknown>): Promise<boolean> => {
    setSubmitting(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      );
      if (!ok) throw new Error(data.error || "Couldn't save this change");
      toast.success("Saved as a request. It can be published once the site checks pass (about 2 minutes).");
      setHighlight(data.pullNumber);
      if (data.request) setPending((p) => ({ ...p, added: [data.request as unknown as SectionRequest, ...p.added] }));
      closeEditor();
      void loadOverview();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save this change");
      return false;
    } finally {
      setSubmitting(false);
    }
  };
  /** Send one change (JSON editors and "Shown on the portal" keep saving straight away). */
  const send = (change: unknown, images?: ItemSubmit["images"]) => sendBody({ change, images: images?.length ? images : undefined });

  const tgt = () => ({ scope, type: type as SectionType, ...(needsTeam ? { team } : {}) });
  const itemTeam = needsTeam ? team : undefined;
  const teamLabel = (t: string) => (CLUB_TEAMS.includes(t) ? teamName(t) : scopeName(t));

  // What is published now, per team, to tell which staged changes are out of date (nothing is converted
  // silently: see staleReason). This team's list is the one on screen; other teams' lists are fetched.
  const [otherFps, setOtherFps] = useState<{ key: string; fps: PublishedFingerprints }>({ key: "", fps: {} });
  const fetchTeamFps = async (t: string): Promise<Record<string, string>> => {
    const qs = new URLSearchParams({ scope, type: type as string });
    if (t) qs.set("team", t);
    const { ok, data } = await readApiJson(await fetch(`/api/sections/content?${qs}`));
    if (!ok) throw new Error(data.error || "Couldn't check what is published");
    return fingerprintsOf(Array.isArray(data.data) ? (data.data as Item[]) : []);
  };
  const teamsSig = trayTeams(tray).join("|");
  useEffect(() => {
    if (!trayKey || !teamsSig) return;
    const others = teamsSig.split("|").filter((t) => t !== (itemTeam ?? ""));
    if (others.length === 0) return;
    let cancelled = false;
    void (async () => {
      const fps: PublishedFingerprints = {};
      for (const t of others) {
        try {
          fps[t] = await fetchTeamFps(t);
        } catch {
          // left unchecked here; saving checks again and the server refuses anything out of date
        }
      }
      if (!cancelled) setOtherFps({ key: trayKey, fps });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trayKey, teamsSig, itemTeam, content]);
  const livePublished: PublishedFingerprints = {
    ...(otherFps.key === trayKey ? otherFps.fps : {}),
    ...(contentFor === ckey && Array.isArray(content) ? { [itemTeam ?? ""]: fingerprintsOf(content as Item[]) } : {}),
  };
  const stale = staleChanges(tray, livePublished);

  /** The items as they will be once the tray is saved (removed ones left out), for ordering. */
  const currentEntries = (): OrderEntry[] => {
    const mine = tray.filter((c) => (c.team ?? "") === (itemTeam ?? ""));
    const pubs = (Array.isArray(content) ? (content as Item[]) : [])
      .filter((i) => !mine.some((c) => c.slug === i.slug && c.op === "remove"))
      .map((i) => ({ slug: i.slug, fm: mine.find((c) => c.slug === i.slug && c.op === "edit")?.frontmatter ?? i.frontmatter }));
    const adds = mine.filter((c) => c.op === "add").map((c) => ({ slug: c.slug, fm: c.frontmatter ?? {} }));
    return [...pubs, ...adds];
  };

  /** Move one item a step up or down: stages new order values for the items whose place changed (one request). */
  const moveItem = (slug: string, dir: -1 | 1, steps = 1) => {
    if (!type) return;
    // A drag is the same as pressing the arrow `steps` times: plan each step on the updated order, then stage once.
    let entries = currentEntries();
    let plan: Record<string, number> | null = null;
    for (let k = 0; k < steps; k++) {
      const step = planMove(type, entries, slug, dir);
      if (!step) break;
      plan = { ...(plan ?? {}), ...step };
      entries = entries.map((e) => (step[e.slug] !== undefined ? { ...e, fm: { ...e.fm, order: step[e.slug] } } : e));
    }
    if (!plan) return;
    const published = Array.isArray(content) ? (content as Item[]) : [];
    const next = stageOrders(
      tray,
      Object.entries(plan).map(([s, order]) => {
        const pub = published.find((i) => i.slug === s);
        return {
          slug: s,
          ...(itemTeam ? { team: itemTeam } : {}),
          title: itemTitle(type, entries.find((x) => x.slug === s)?.fm ?? {}, s),
          order,
          ...(pub ? { published: { frontmatter: pub.frontmatter, body: pub.body, fingerprint: itemFingerprint(pub.frontmatter, pub.body) } } : {}),
        };
      })
    );
    const problem = trayProblem(next);
    if (problem) {
      toast.error(problem);
      return;
    }
    setTray(() => next);
  };

  /** Item forms stage into the tray instead of saving a request each time. */
  const submitItem = (s: ItemSubmit) => {
    if (!type || editor?.kind !== "item") return;
    const onMain = Array.isArray(content) && (content as Item[]).some((i) => i.slug === s.slug);
    if (editor.mode === "create" && (onMain || stagedFor(tray, itemTeam, s.slug))) {
      toast.error(onMain ? `An item called "${s.slug}" already exists. Pick another short name.` : `"${s.slug}" is already in your pending changes. Pick another short name.`);
      return;
    }
    const frontmatter = editor.mode === "create" && isOrdered(type) && s.frontmatter.order === undefined ? { ...s.frontmatter, order: nextOrder(currentEntries()) } : s.frontmatter;
    const staged: Omit<StagedChange, "op"> = {
      slug: s.slug,
      ...(itemTeam ? { team: itemTeam } : {}),
      title: itemTitle(type, s.frontmatter, s.slug),
      frontmatter,
      body: s.body,
      ...(s.images.length ? { images: s.images } : {}),
    };
    const existing = onMain ? (content as Item[]).find((i) => i.slug === s.slug) : undefined;
    if (existing && stagedFor(tray, itemTeam, s.slug)?.op === "add") {
      toast.error(`An item called "${s.slug}" was published after you added this. Undo it in your pending changes and add yours again with another short name.`);
      return;
    }
    const next = stageSave(tray, staged, onMain, existing ? itemFingerprint(existing.frontmatter, existing.body) : undefined);
    const problem = trayProblem(next);
    if (problem) {
      toast.error(problem);
      return;
    }
    setTray(() => next);
    closeEditor();
    toast.success("Added to your pending changes. Nothing is saved as a request until you save them.");
  };

  const removeItem = (item: Item) => {
    if (!type) return;
    setTray((t) => stageRemove(t, { slug: item.slug, team: itemTeam, title: itemTitle(type, item.frontmatter, item.slug) }, true, itemFingerprint(item.frontmatter, item.body)));
  };

  const saveTray = async () => {
    if (!type || tray.length === 0) return;
    const problem = trayProblem(tray);
    if (problem) {
      toast.error(problem);
      return;
    }
    // Look at what is published right now, for every team in the tray, before saving anything.
    try {
      const fresh: PublishedFingerprints = {};
      for (const t of trayTeams(tray)) fresh[t] = await fetchTeamFps(t);
      if (Object.keys(staleChanges(tray, fresh)).length > 0) {
        setOtherFps({ key: trayKey, fps: fresh });
        void loadContent(true);
        toast.error("Some pending changes are out of date: the live site changed after you staged them. Review or undo them (marked in red), then save.");
        return;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't check what is published. Try again.");
      return;
    }
    const ok = await sendBody({ changes: toRequestChanges(tray, scope, type) });
    if (ok) setTray(() => []);
  };

  /** Editing an item that already has a pending change edits that pending change. */
  const startEdit = (item: Item) => {
    const staged = stagedFor(tray, itemTeam, item.slug);
    if (staged && staged.op !== "remove") startEditStaged(staged);
    else setEditor({ kind: "item", mode: "edit", initial: item });
  };
  const startEditStaged = (c: StagedChange) =>
    setEditor({ kind: "item", mode: "edit", initial: { slug: c.slug, frontmatter: c.frontmatter ?? {}, body: c.body ?? "" }, initialImages: c.images });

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
        {reconcileRequests(overview.requests, pending, Date.now()).length ? (
          <RequestsList requests={reconcileRequests(overview.requests, pending, Date.now())} highlight={highlight} onChanged={(closed) => { setPending((p) => ({ ...p, closed: [...p.closed, closed] })); void loadOverview(); }} onRefresh={() => void loadOverview()} refreshing={refreshing} />
        ) : null}
      </div>
    );
  }

  const requests = reconcileRequests(overview.requests, pending, Date.now());
  const managed = overview.managed.find((m) => m.vertical === scope) ?? null;
  const list = Array.isArray(content) ? (content as Item[]) : null;
  const rows = type
    ? shownItems(
        list ?? [],
        tray,
        itemTeam,
        (item) => ({ title: itemTitle(type, item.frontmatter, item.slug), subtitle: itemSubtitle(type, item.frontmatter) }),
        (c) => ({ title: itemTitle(type, c.frontmatter ?? {}, c.slug), subtitle: itemSubtitle(type, c.frontmatter ?? {}) })
      )
    : [];
  const ordered = !!type && isOrdered(type);
  const shown = (() => {
    if (!type || !ordered) return rows;
    const fms = new Map(currentEntries().map((x) => [x.slug, x.fm]));
    const keyed = rows.map((r) => ({ slug: r.row.slug, fm: fms.get(r.row.slug) ?? r.item?.frontmatter ?? {}, r }));
    return sortForPortal(type, keyed).map((x) => x.r);
  })();
  const movable = shown.filter((r) => r.row.badge !== "removed");
  // Live preview (owner rule 2026-12-03): the section as the site will show it, with the published items, the changes
  // waiting in Pending changes, and the edit on screen.
  const previewSections = configFailed ? undefined : (configSections(config) as { type: string; title?: string; heading?: string }[] | undefined);
  const previewItems = (): PreviewItem[] => {
    const mine = tray.filter((c) => (c.team ?? "") === (itemTeam ?? ""));
    const pubs = (list ?? [])
      .filter((i) => !mine.some((c) => c.slug === i.slug && c.op === "remove"))
      .map((i) => {
        const e = mine.find((c) => c.slug === i.slug && c.op === "edit");
        return e ? { slug: i.slug, frontmatter: e.frontmatter ?? {}, body: e.body ?? "" } : i;
      });
    const adds = mine.filter((c) => c.op === "add").map((c) => ({ slug: c.slug, frontmatter: c.frontmatter ?? {}, body: c.body ?? "" }));
    return [...pubs, ...adds];
  };
  const jsonPreview = (json: unknown) => sectionPreview({ scope, type: type as SectionType, sections: previewSections, json });
  const form = type ? TYPE_FORMS[type] : undefined;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="min-w-0">
        <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">Sections</h1>
        <p className="mt-1 text-sm text-muted">
          The parts of your portal that you manage here: events, projects, leaderboards and more. Add, edit and remove items, then save them together as one request and publish it once the site checks pass.
        </p>
      </header>

      {scope === "club" && type === "people" ? (
        <p className="mt-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
          Who is a Head, Deputy or Member (and their access) is set in <Link href="/admin/roles" className="font-semibold underline">Team &amp; roles</Link>.
        </p>
      ) : null}

      <RequestsList
        requests={requests}
        highlight={highlight}
        disabled={locked}
        onChanged={(closed, how) => {
          setPending((p) => ({ ...p, closed: [...p.closed, closed] }));
          setHighlight(null);
          if (how === "published") afterPublish();
          else void loadOverview();
        }}
        onRefresh={() => void loadOverview()}
        refreshing={refreshing}
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="sections-scope" className="sr-only">
          Which part of the club
        </label>
        <Select id="sections-scope" value={scope} disabled={locked} onChange={(e) => guarded("scope", () => setScope(e.target.value))} className="sm:w-64">
          {targets.map((t) => (
            <option key={t.scope} value={t.scope}>
              {scopeName(t.scope)}
            </option>
          ))}
        </Select>
      </div>

      {target?.manage ? (
        <div className="mt-5 space-y-4">
          {config === undefined ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <ConfigPanel
              key={scope}
              scope={scope}
              data={config as never}
              submitting={submitting}
              requestOpen={hasOpenConfigRequest(requests, scope)}
              settling={settling}
              onSubmit={(data) => void send({ target: { scope, type: "sections" }, mode: "config", data })}
              onDirtyChange={setConfigDirty}
            />
          )}
          {scope === "club" && overview.superadmin && overview.clubGrants ? (
            <ClubAccessPanel grants={overview.clubGrants} people={overview.clubPeople} onChanged={() => void loadOverview()} onDirtyChange={setAccessDirty} />
          ) : null}
          {managed ? <AccessPanel managed={managed} onChanged={() => void loadOverview()} onDirtyChange={setAccessDirty} /> : null}
        </div>
      ) : null}
      {overview.superadmin && overview.prHeads ? (
        <div className="mt-4">
          <PrHeadsPanel prHeads={overview.prHeads} onChanged={() => void loadOverview()} onDirtyChange={setPrDirty} />
        </div>
      ) : null}

      <section className="mt-6" aria-labelledby="sections-content">
        <h2 id="sections-content" className="text-[13px] font-bold uppercase tracking-wide text-muted">
          Edit content
        </h2>
        <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Section">
          {(target?.types ?? []).map((t) => (
            <Button key={t} size="sm" variant={t === type ? "primary" : "secondary"} role="tab" aria-selected={t === type} disabled={locked} onClick={() => guarded("type", () => setType(t))}>
              {t === "about" ? "Tagline & About" : typeLabel(t)}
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
                <Select id="sections-team" value={team} disabled={locked} onChange={(e) => guarded("team", () => setTeam(e.target.value))} className="sm:w-64">
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {teamLabel(t)}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <SectionStatusLine type={type} sections={configFailed ? undefined : configSections(config)} site={siteName(scope)} canSwitch={manage} />

            {def.kind === "items" && content !== undefined ? (
              <PendingChanges
                tray={tray}
                noun={form?.noun ?? "item"}
                teamLabel={teamLabel}
                saving={submitting}
                disabled={locked}
                onUndo={(key) => setTray((t) => unstage(t, key))}
                onSave={() => void saveTray()}
                stale={stale}
              />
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
                      onCancel={() => guarded("cancel", closeEditor)}
                      onDirtyChange={setEditorDirty}
                      preview={jsonPreview}
                    />
                  ) : type === "about" ? (
                    <AboutEditor initial={content as never} submitting={submitting} scope={scope} sections={configFailed ? undefined : configSections(config)}
                      onSubmit={data=>void send({target:tgt(),mode:"json",data})}
                      onCancel={()=>guarded("cancel",closeEditor)} onDirtyChange={setEditorDirty}/>
                  ) : type === "q-and-a" ? (
                    <QuestionsEditor initial={content as never} submitting={submitting} preview={jsonPreview}
                      onSubmit={data=>void send({target:tgt(),mode:"json",data})}
                      onCancel={()=>guarded("cancel",closeEditor)} onDirtyChange={setEditorDirty}/>
                  ) : (
                    <RoadmapEditor
                      scope={scope}
                      preview={jsonPreview}
                      initial={content as never}
                      submitting={submitting}
                      onSubmit={(data) => void send({ target: tgt(), mode: "json", data })}
                      onCancel={() => guarded("cancel", closeEditor)}
                      onDirtyChange={setEditorDirty}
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
                  {needsTeam ? ` · ${teamLabel(team)}` : ""}
                </h3>
                <ItemEditor
                  key={`${scope}/${type}/${team}/${editor.initial?.slug ?? "new"}`}
                  type={type}
                  scope={scope}
                  mode={editor.mode}
                  initial={editor.initial}
                  initialImages={editor.initialImages}
                  submitLabel="Add to pending changes"
                  submitting={submitting}
                  onSubmit={(s) => void submitItem(s)}
                  onCancel={() => guarded("cancel", closeEditor)}
                  onDirtyChange={setEditorDirty}
                  preview={(draft) => sectionPreview({ scope, type, sections: previewSections, items: previewItems(), draft, team: itemTeam })}
                />
              </Card>
            ) : (
              <>
                <div className="flex justify-end">
                  <Button size="sm" variant="primary" icon={Plus} disabled={locked || (needsTeam && !team)} onClick={() => setEditor({ kind: "item", mode: "create" })}>
                    Add {form?.noun ?? "item"}
                  </Button>
                </div>
                {rows.length === 0 ? (
                  <EmptyState illustration={NoArticles} title={`No ${typeLabel(type).toLowerCase()} yet`} body="Add the first one with the button above." />
                ) : (
                  <SortableList
                    items={shown}
                    getId={({ row }) => `${row.badge ?? "live"}-${row.slug}`}
                    label={({ row }) => row.title}
                    disabled={!ordered || locked}
                    itemDisabled={({ row }) => row.badge === "removed"}
                    onMove={(from, to) => {
                      // Same as pressing the arrows: count places among the rows that can move.
                      const a = movable.findIndex((m) => m.row.slug === shown[from]?.row.slug);
                      const b = movable.findIndex((m) => m.row.slug === shown[to]?.row.slug);
                      if (a < 0 || b < 0 || a === b) return;
                      moveItem(shown[from].row.slug, b > a ? 1 : -1, Math.abs(b - a));
                    }}
                    renderItem={({ item, row }, _index, handle) => {
                    const staged = stagedFor(tray, itemTeam, row.slug);
                    return (
                      <Card className={`flex flex-wrap items-center gap-3 ${row.badge === "removed" ? "opacity-70" : ""}`}>
                        {ordered && row.badge !== "removed" ? handle : null}
                        <div className="min-w-0 flex-1">
                          <p className={`truncate font-semibold ${row.badge === "removed" ? "line-through" : ""}`}>{row.title}</p>
                          {row.subtitle ? <p className="truncate text-[13px] text-muted">{row.subtitle}</p> : null}
                          {row.badge === "removed" ? <p className="text-[13px] text-muted">Still on the website until this change is saved and published.</p> : null}
                        </div>
                        {ordered && row.badge !== "removed" ? (
                          <div className="flex items-center gap-1">
                            <IconButton size="sm" icon={ArrowUp} label="Move up" disabled={locked || movable[0]?.row.slug === row.slug} onClick={() => moveItem(row.slug, -1)} />
                            <IconButton size="sm" icon={ArrowDown} label="Move down" disabled={locked || movable[movable.length - 1]?.row.slug === row.slug} onClick={() => moveItem(row.slug, 1)} />
                          </div>
                        ) : null}
                        {row.badge === "new" ? <Badge tone="success">New</Badge> : null}
                        {row.badge === "edited" ? <Badge tone="accent">Edited</Badge> : null}
                        {row.badge === "removed" ? <Badge tone="danger">Will be removed</Badge> : null}
                        {row.badge !== "removed" ? (
                          <Button size="sm" icon={Pencil} disabled={locked} onClick={() => (item ? startEdit(item) : staged && startEditStaged(staged))}>
                            Edit
                          </Button>
                        ) : null}
                        {row.badge === null && item ? (
                          <Button size="sm" variant="ghost" icon={Trash2} disabled={locked} onClick={() => removeItem(item)}>
                            Remove
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" icon={Undo2} disabled={locked} onClick={() => setTray((t) => unstage(t, stageKey(itemTeam, row.slug)))}>
                            Undo
                          </Button>
                        )}
                        {row.badge === "edited" && item ? (
                          <Button size="sm" variant="ghost" icon={Trash2} disabled={locked} onClick={() => removeItem(item)}>
                            Remove
                          </Button>
                        ) : null}
                      </Card>
                    );
                  }} />
                )}
              </>
            )}
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={discardAsk !== null}
        title={discardAsk?.keep ? "Switch to another section?" : "Throw away your unsaved changes?"}
        confirmLabel={discardAsk?.keep ? "Switch" : "Throw away"}
        cancelLabel={discardAsk?.keep ? "Stay here" : "Keep editing"}
        onCancel={() => setDiscardAsk(null)}
        onConfirm={() => {
          const ask = discardAsk;
          setDiscardAsk(null);
          setEditorDirty(false);
          setConfigDirty(false);
          setAccessDirty(false);
          ask?.apply();
        }}
        message={
          discardAsk?.keep ? (
            <p>You have pending changes that aren&apos;t saved as a request yet. They are kept on this device, and you will see them again when you come back to this section.</p>
          ) : (
            <p>You have changes that aren&apos;t saved as a request yet. If you carry on, they are lost.</p>
          )
        }
      />
    </div>
  );
}
