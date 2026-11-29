// "Pending changes" tray for the Sections screen (2026-11-29): adding, editing and removing items stages a
// change here instead of saving a request each time; one button then saves them all as ONE request.
// Everything in this file is pure (no React, no network) so the rules are unit-tested.
import { MAX_REQUEST_IMAGE_BYTES } from "@/lib/hooks/apiClient";

export type StagedOp = "add" | "edit" | "remove";
export interface StagedImage {
  field: "poster" | "photo";
  filename: string;
  base64: string;
}
export interface StagedChange {
  op: StagedOp;
  slug: string;
  /** People only: which team's folder the person is in. */
  team?: string;
  /** Shown in the tray and the list (the item's title when it was staged). */
  title: string;
  frontmatter?: Record<string, unknown>;
  body?: string;
  images?: StagedImage[];
}
export type Tray = StagedChange[];

/** Most changes one request can hold (the server enforces the same number). */
export const TRAY_MAX_CHANGES = 30;
/**
 * Most picture data (base64) that can wait in the tray. The server only accepts about 4.5 MB per save, so this
 * is the same limit one save has always had; the tray refuses more at the moment you add it, not at the end.
 */
export const TRAY_MAX_IMAGE_BYTES = MAX_REQUEST_IMAGE_BYTES;

export const stageKey = (team: string | undefined, slug: string) => `${team ?? ""}/${slug}`;
const keyOf = (c: { team?: string; slug: string }) => stageKey(c.team, c.slug);

export function trayImageBytes(tray: Tray): number {
  return tray.reduce((sum, c) => sum + (c.images ?? []).reduce((s, i) => s + i.base64.length, 0), 0);
}

/** Why this tray can't be kept or saved (plain words), or null. */
export function trayProblem(tray: Tray): string | null {
  if (tray.length > TRAY_MAX_CHANGES) return `A request can hold at most ${TRAY_MAX_CHANGES} changes. Save these first, then add the rest.`;
  if (trayImageBytes(tray) > TRAY_MAX_IMAGE_BYTES) {
    return "The pictures in your pending changes are too big to save together (about 3.5 MB in total). Save these changes first, or use smaller pictures.";
  }
  return null;
}

/**
 * Stage an add/edit. `onMain` says whether the item is already published; that decides add vs edit, so
 * editing something you just added stays an "add" with the new content. Replaces any staged change to the same item.
 */
export function stageSave(tray: Tray, c: Omit<StagedChange, "op">, onMain: boolean): Tray {
  const next: StagedChange = { ...c, op: onMain ? "edit" : "add" };
  const k = keyOf(c);
  return tray.some((x) => keyOf(x) === k) ? tray.map((x) => (keyOf(x) === k ? next : x)) : [...tray, next];
}

/** Stage a removal. Removing something that was only staged as new just forgets it. */
export function stageRemove(tray: Tray, c: { slug: string; team?: string; title: string }, onMain: boolean): Tray {
  const k = keyOf(c);
  const rest = tray.filter((x) => keyOf(x) !== k);
  if (!onMain) return rest;
  return [...rest, { op: "remove", slug: c.slug, team: c.team, title: c.title }];
}

/** Undo one staged change. */
export function unstage(tray: Tray, key: string): Tray {
  return tray.filter((x) => keyOf(x) !== key);
}

export const stagedFor = (tray: Tray, team: string | undefined, slug: string): StagedChange | undefined => tray.find((x) => keyOf(x) === stageKey(team, slug));

/** "Save 3 changes as one request" (the button text). */
export function saveLabel(n: number): string {
  return n === 1 ? "Save 1 change as one request" : `Save ${n} changes as one request`;
}

/** "2 added, 1 edited, 1 removed" for a short summary line. */
export function traySummary(tray: Tray): string {
  const n = (op: StagedOp) => tray.filter((c) => c.op === op).length;
  return ([
    [n("add"), "added"],
    [n("edit"), "edited"],
    [n("remove"), "removed"],
  ] as const)
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${count} ${word}`)
    .join(", ");
}

/** One line for the tray: "Add event “Hack night”", with the team's name for people. */
export function changeLabel(c: StagedChange, noun: string, teamLabel?: (team: string) => string): string {
  const verb = c.op === "add" ? "Add" : c.op === "edit" ? "Edit" : "Remove";
  return `${verb} ${noun} “${c.title}”${c.team ? ` · ${teamLabel ? teamLabel(c.team) : c.team}` : ""}`;
}

export interface ShownItem {
  slug: string;
  title: string;
  subtitle: string;
  /** What the list shows next to it: nothing, "new", "edited" or "will be removed". */
  badge: "new" | "edited" | "removed" | null;
}

/**
 * The item list as it will look once the tray is saved: published items marked edited / will be removed,
 * plus staged additions at the top. `team` limits the staged rows to one team (people).
 */
export function shownItems<T extends { slug: string }>(
  published: T[],
  tray: Tray,
  team: string | undefined,
  describe: (item: T) => { title: string; subtitle: string },
  describeStaged: (c: StagedChange) => { title: string; subtitle: string }
): { item: T | null; row: ShownItem }[] {
  const mine = tray.filter((c) => (c.team ?? "") === (team ?? ""));
  const rows: { item: T | null; row: ShownItem }[] = [];
  for (const c of mine) {
    if (c.op === "add") rows.push({ item: null, row: { slug: c.slug, ...describeStaged(c), badge: "new" } });
  }
  for (const item of published) {
    const c = mine.find((x) => x.slug === item.slug && x.op !== "add");
    if (!c) rows.push({ item, row: { slug: item.slug, ...describe(item), badge: null } });
    else if (c.op === "edit") rows.push({ item, row: { slug: item.slug, ...describeStaged(c), badge: "edited" } });
    else rows.push({ item, row: { slug: item.slug, ...describe(item), badge: "removed" } });
  }
  return rows;
}

/**
 * After the published list is (re)read, make the staged changes of that team agree with it: an "add" for
 * something that now exists becomes an edit, an "edit" of something that is gone becomes an add, and a removal
 * of something already gone is dropped. Other teams' changes are left alone.
 */
export function settleTray(tray: Tray, team: string | undefined, publishedSlugs: string[]): Tray {
  const have = new Set(publishedSlugs);
  const out: Tray = [];
  for (const c of tray) {
    if ((c.team ?? "") !== (team ?? "")) {
      out.push(c);
    } else if (c.op === "remove") {
      if (have.has(c.slug)) out.push(c);
    } else {
      out.push({ ...c, op: have.has(c.slug) ? "edit" : "add" });
    }
  }
  return out;
}

/** The `changes` the server takes, for one scope and section type. */
export function toRequestChanges(tray: Tray, scope: string, type: string) {
  return tray.map((c) => {
    const target = { scope, type, ...(c.team ? { team: c.team } : {}) };
    if (c.op === "remove") return { target, mode: "delete" as const, slug: c.slug };
    return {
      target,
      mode: "save" as const,
      slug: c.slug,
      frontmatter: c.frontmatter ?? {},
      body: c.body ?? "",
      create: c.op === "add",
      ...(c.images?.length ? { images: c.images } : {}),
    };
  });
}

// ---- Keeping the tray across a refresh (localStorage, one tray per scope + section type) ----

export const trayStorageKey = (scope: string, type: string) => `cc-studio-sections-tray:${scope}/${type}`;

export function serializeTray(tray: Tray): string {
  return JSON.stringify({ v: 1, tray });
}

/** Read a stored tray; anything unreadable or malformed is dropped (never trusted). */
export function parseTray(raw: string | null): Tray {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { v?: number; tray?: unknown };
    if (data?.v !== 1 || !Array.isArray(data.tray)) return [];
    const out: Tray = [];
    const seen = new Set<string>();
    for (const x of data.tray as Partial<StagedChange>[]) {
      if (!x || typeof x !== "object") continue;
      if (x.op !== "add" && x.op !== "edit" && x.op !== "remove") continue;
      if (typeof x.slug !== "string" || typeof x.title !== "string") continue;
      if (x.team !== undefined && typeof x.team !== "string") continue;
      if (x.op !== "remove" && (!x.frontmatter || typeof x.frontmatter !== "object" || Array.isArray(x.frontmatter))) continue;
      const images = Array.isArray(x.images)
        ? x.images.filter((i) => i && (i.field === "poster" || i.field === "photo") && typeof i.filename === "string" && typeof i.base64 === "string")
        : undefined;
      const c: StagedChange = { op: x.op, slug: x.slug, title: x.title, ...(x.team ? { team: x.team } : {}) };
      if (x.op !== "remove") {
        c.frontmatter = x.frontmatter;
        c.body = typeof x.body === "string" ? x.body : "";
        if (images?.length) c.images = images;
      }
      const k = keyOf(c);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(c);
    }
    return out.slice(0, TRAY_MAX_CHANGES);
  } catch {
    return [];
  }
}

/** Switching section or vertical keeps the tray (it is stored per section), but say so instead of doing it silently. */
export function switchNeedsTrayNotice(kind: "scope" | "type" | "team" | "cancel", trayCount: number): boolean {
  return trayCount > 0 && (kind === "scope" || kind === "type");
}
