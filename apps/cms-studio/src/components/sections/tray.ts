// "Pending changes" tray for the Sections screen (2026-11-29): adding, editing and removing items stages a
// change here instead of saving a request each time; one button then saves them all as ONE request.
// Everything in this file is pure (no React, no network) so the rules are unit-tested.
import { MAX_REQUEST_IMAGE_BYTES } from "@/lib/hooks/apiClient";

export type StagedOp = "add" | "edit" | "remove";
export interface StagedImage {
  field: "poster" | "photo" | `people.${number}.photo`;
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
  /**
   * Fingerprint (lib/itemFingerprint) of the published item this change was made from; null for an add.
   * Missing (older trays) means "can't tell", which is treated as changed since.
   */
  base?: string | null;
}
export type Tray = StagedChange[];

/** Most changes one request can hold (the server enforces the same number). */
export const TRAY_MAX_CHANGES = 30;
/**
 * Most picture data (base64) that can wait in the tray. The server only accepts about 4.5 MB per save, so this
 * is the same limit one save has always had; the tray refuses more at the moment you add it, not at the end.
 */
export const TRAY_MAX_IMAGE_BYTES = MAX_REQUEST_IMAGE_BYTES;
/** Most files one request may change, item files and new pictures together (the server enforces the same number). */
export const TRAY_MAX_FILES = 40;
/** The save is one request of about 4.5 MB at most; stay clearly under it (pictures, text and fields together). */
export const TRAY_MAX_REQUEST_BYTES = 4_200_000;

export const stageKey = (team: string | undefined, slug: string) => `${team ?? ""}/${slug}`;
const keyOf = (c: { team?: string; slug: string }) => stageKey(c.team, c.slug);

export function trayImageBytes(tray: Tray): number {
  return tray.reduce((sum, c) => sum + (c.images ?? []).reduce((s, i) => s + i.base64.length, 0), 0);
}

/** Files this tray writes: one per change plus every new picture. */
export function trayFileCount(tray: Tray): number {
  return tray.reduce((n, c) => n + 1 + (c.images?.length ?? 0), 0);
}

/** Why this tray can't be kept or saved (plain words), or null. */
export function trayProblem(tray: Tray): string | null {
  if (tray.length > TRAY_MAX_CHANGES) return `A request can hold at most ${TRAY_MAX_CHANGES} changes. Save these first, then add the rest.`;
  if (trayFileCount(tray) > TRAY_MAX_FILES) {
    return `A request can change at most ${TRAY_MAX_FILES} files, and each picture counts as one (you have ${trayFileCount(tray)}). Save these changes first, then add the rest.`;
  }
  if (trayImageBytes(tray) > TRAY_MAX_IMAGE_BYTES) {
    return "The pictures in your pending changes are too big to save together (about 3.5 MB in total). Save these changes first, or use smaller pictures.";
  }
  if (JSON.stringify(tray).length > TRAY_MAX_REQUEST_BYTES) {
    return "Your pending changes are too big to save together (about 4 MB in total). Save these changes first, or use smaller pictures.";
  }
  return null;
}

/**
 * Stage an add/edit. `onMain` says whether the item is already published; that decides add vs edit, so
 * editing something you just added stays an "add" with the new content. Replaces any staged change to the same item.
 * `base` is the fingerprint of the published item you edited from (see staleReason).
 */
export function stageSave(tray: Tray, c: Omit<StagedChange, "op" | "base">, onMain: boolean, base?: string): Tray {
  const next: StagedChange = { ...c, op: onMain ? "edit" : "add", ...(onMain ? (base !== undefined ? { base } : {}) : { base: null }) };
  const k = keyOf(c);
  return tray.some((x) => keyOf(x) === k) ? tray.map((x) => (keyOf(x) === k ? next : x)) : [...tray, next];
}

/** Stage a removal. Removing something that was only staged as new just forgets it. */
export function stageRemove(tray: Tray, c: { slug: string; team?: string; title: string }, onMain: boolean, base?: string): Tray {
  const k = keyOf(c);
  const rest = tray.filter((x) => keyOf(x) !== k);
  if (!onMain) return rest;
  return [...rest, { op: "remove", slug: c.slug, team: c.team, title: c.title, ...(base !== undefined ? { base } : {}) }];
}

/** Undo one staged change. */
export function unstage(tray: Tray, key: string): Tray {
  return tray.filter((x) => keyOf(x) !== key);
}

export const stagedFor = (tray: Tray, team: string | undefined, slug: string): StagedChange | undefined => tray.find((x) => keyOf(x) === stageKey(team, slug));

/** "Save 3 changes as one request" (the button text). */
export function saveLabel(n: number): string {
  if (n === 0) return "Nothing to save yet";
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

/** Slug to fingerprint of what is published right now, per team ("" for sections without teams). */
export type PublishedFingerprints = Record<string, Record<string, string>>;

/**
 * Why a staged change no longer means what it did when it was staged (plain words), or null. `current` is the
 * fingerprint of the published item now (undefined when it isn't published). Nothing is converted silently:
 * an add never turns into an edit (it would overwrite someone else's new item), and an edit of a removed item
 * never turns into an add (it would bring it back). The user re-reviews the change or undoes it.
 */
export function staleReason(c: StagedChange, current: string | undefined): string | null {
  if (c.op === "add") {
    return current !== undefined ? "Someone published an item with this short name after you added this. Undo it and add yours again with another name." : null;
  }
  if (current === undefined) {
    return c.op === "edit" ? "This item was removed from the live site after you edited it. Undo this change." : "This item is already gone from the live site. Undo this change.";
  }
  if (c.base === undefined || c.base === null || c.base !== current) {
    return c.op === "edit"
      ? "Changed since you staged this: the item was changed on the live site. Open it to review it again, or undo this change."
      : "Changed since you staged this: the item was changed on the live site. Undo this removal, then look at the item again.";
  }
  return null;
}

/**
 * Which staged changes are out of date against what is published (key to message). Teams whose list is not in
 * `published` yet are not judged here. Saving is blocked while this is not empty.
 */
export function staleChanges(tray: Tray, published: PublishedFingerprints): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of tray) {
    const list = published[c.team ?? ""];
    if (!list) continue;
    const why = staleReason(c, list[c.slug]);
    if (why) out[keyOf(c)] = why;
  }
  return out;
}

/** Teams ("" when the section has none) that have staged changes, so each one's published list can be checked. */
export const trayTeams = (tray: Tray): string[] => [...new Set(tray.map((c) => c.team ?? ""))];

/** The `changes` the server takes, for one scope and section type. */
export function toRequestChanges(tray: Tray, scope: string, type: string) {
  return tray.map((c) => {
    const target = { scope, type, ...(c.team ? { team: c.team } : {}) };
    if (c.op === "remove") return { target, mode: "delete" as const, slug: c.slug, ...(c.base !== undefined ? { base: c.base } : {}) };
    return {
      target,
      mode: "save" as const,
      slug: c.slug,
      frontmatter: c.frontmatter ?? {},
      body: c.body ?? "",
      create: c.op === "add",
      ...(c.base !== undefined ? { base: c.base } : {}),
      ...(c.images?.length ? { images: c.images } : {}),
    };
  });
}

// ---- Keeping the tray across a refresh (localStorage, one tray per person + scope + section type) ----

const TRAY_PREFIX = "cc-studio-sections-tray:";
/** One tray per signed-in person, scope and section type (a shared browser never mixes people's trays). */
export const trayStorageKey = (login: string, scope: string, type: string) => `${TRAY_PREFIX}${login.toLowerCase()}:${scope}/${type}`;

/** The part of Storage the helpers below need (so they can be tested without a browser). */
export interface TrayStorage {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

function trayKeys(storage: TrayStorage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(TRAY_PREFIX)) keys.push(k);
  }
  return keys;
}

/** Split a tray key into login and scope; keys from before trays were per person have no login. */
function parseTrayKey(key: string): { login: string | null; scope: string } {
  const rest = key.slice(TRAY_PREFIX.length);
  const m = /^([^:/]+):([^/]+)\/[^/]+$/.exec(rest);
  if (m) return { login: m[1], scope: m[2] };
  return { login: null, scope: rest.split("/")[0] };
}

/** Sign out: forget this person's trays (and any older tray that has no owner) on this device. */
export function clearUserTrays(storage: TrayStorage, login: string): number {
  let n = 0;
  for (const k of trayKeys(storage)) {
    const p = parseTrayKey(k);
    if (p.login === null || p.login === login.toLowerCase()) {
      storage.removeItem(k);
      n++;
    }
  }
  return n;
}

/** Forget this person's trays for sections they can no longer edit (and any owner-less older tray). */
export function pruneTrays(storage: TrayStorage, login: string, scopes: string[]): number {
  let n = 0;
  for (const k of trayKeys(storage)) {
    const p = parseTrayKey(k);
    if (p.login === null || (p.login === login.toLowerCase() && !scopes.includes(p.scope))) {
      storage.removeItem(k);
      n++;
    }
  }
  return n;
}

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
        ? x.images.filter((i) => i && (i.field === "poster" || i.field === "photo" || /^people\.[0-7]\.photo$/.test(i.field)) && typeof i.filename === "string" && typeof i.base64 === "string")
        : undefined;
      const c: StagedChange = { op: x.op, slug: x.slug, title: x.title, ...(x.team ? { team: x.team } : {}) };
      if (x.op === "add") c.base = null;
      else if (typeof x.base === "string") c.base = x.base;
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
