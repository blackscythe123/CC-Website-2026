// Reordering for Sections (2026-12-01): sections whose schema has an `order` field are arranged with Move up /
// Move down instead of typing numbers. A move rewrites `order` on as few items as possible and stages them like any
// edit, so the Pending changes tray saves it as one request. Pure (no React), so the rules are unit-tested.
import { stageSave, unstage, stageKey, type Tray } from "./tray";

type Fm = Record<string, unknown>;

/** Section types whose schema has an `order` field (people, senior-tapes, find-people, hall-of-fame). */
export const ORDERED_TYPES = ["people", "senior-tapes", "find-people", "hall-of-fame"] as const;
export const isOrdered = (type: string): boolean => (ORDERED_TYPES as readonly string[]).includes(type);

export const DEFAULT_ORDER = 100;
export const MAX_ORDER = 999;

export const orderOf = (fm: Fm): number => (typeof fm.order === "number" && Number.isFinite(fm.order) ? fm.order : DEFAULT_ORDER);

export interface OrderEntry {
  slug: string;
  fm: Fm;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const hallName = (fm: Fm) => str(fm.team) || str((Array.isArray(fm.people) ? (fm.people[0] as Fm | undefined) : undefined)?.name);

/** The tie-breaks the portals use (packages/content-render/src/sections.ts). */
function compare(type: string, a: OrderEntry, b: OrderEntry): number {
  const byOrder = orderOf(a.fm) - orderOf(b.fm);
  if (byOrder) return byOrder;
  if (type === "people") return str(a.fm.name).localeCompare(str(b.fm.name));
  if (type === "hall-of-fame") {
    return str(b.fm.year).localeCompare(str(a.fm.year)) || hallName(a.fm).localeCompare(hallName(b.fm)) || a.slug.localeCompare(b.slug);
  }
  return str(a.fm.title).localeCompare(str(b.fm.title));
}

/** Entries in the order the portal shows them (a new array). */
export function sortForPortal<T extends OrderEntry>(type: string, entries: T[]): T[] {
  return entries.slice().sort((a, b) => compare(type, a, b));
}

/** The order value for a new item: after everything else. */
export function nextOrder(entries: OrderEntry[]): number {
  const top = entries.reduce((m, x) => Math.max(m, orderOf(x.fm)), 0);
  return Math.min(MAX_ORDER, top + 10);
}

/**
 * New `order` values (slug to value) that move one item a step up (-1) or down (+1) in the portal order, or null
 * when it can't move. `entries` are the visible items (any order). Swaps the two neighbours' values when that gives
 * exactly the wanted sequence; otherwise renumbers the list 10, 20, 30... and returns only the values that changed.
 */
export function planMove(type: string, entries: OrderEntry[], slug: string, dir: -1 | 1): Record<string, number> | null {
  const sorted = sortForPortal(type, entries);
  const i = sorted.findIndex((x) => x.slug === slug);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return null;
  const want = sorted.map((x) => x.slug);
  [want[i], want[j]] = [want[j], want[i]];
  const gives = (plan: Record<string, number>) => {
    const after = sorted.map((x) => ({ slug: x.slug, fm: { ...x.fm, ...(plan[x.slug] !== undefined ? { order: plan[x.slug] } : {}) } }));
    return sortForPortal(type, after).map((x) => x.slug).join("\n") === want.join("\n");
  };
  const oa = orderOf(sorted[i].fm);
  const ob = orderOf(sorted[j].fm);
  if (oa !== ob) {
    const swap = { [sorted[i].slug]: ob, [sorted[j].slug]: oa };
    if (gives(swap)) return swap;
  }
  const step = want.length * 10 <= MAX_ORDER ? 10 : 1;
  const bySlug = new Map(sorted.map((x) => [x.slug, x]));
  const plan: Record<string, number> = {};
  want.forEach((s, k) => {
    const value = Math.min(MAX_ORDER, (k + 1) * step);
    if (bySlug.get(s)!.fm.order !== value) plan[s] = value;
  });
  return plan;
}

export interface OrderMove {
  slug: string;
  team?: string;
  title: string;
  order: number;
  /** The item as published (undefined for an item that only exists in the tray). */
  published?: { frontmatter: Fm; body: string; fingerprint: string };
}

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val as Fm).sort(([x], [y]) => x.localeCompare(y))) : val));

/**
 * Stage new order values like a normal edit. A change back to the published order drops the staged edit when
 * nothing else about the item differs, so moving something and moving it back leaves nothing in the tray.
 */
export function stageOrders(tray: Tray, moves: OrderMove[]): Tray {
  let next = tray;
  for (const m of moves) {
    const cur = next.find((c) => c.slug === m.slug && (c.team ?? "") === (m.team ?? "") && c.op !== "remove");
    const base: Fm = cur?.frontmatter ?? m.published?.frontmatter ?? {};
    const fm: Fm = { ...base, order: m.order };
    const pub = m.published;
    if (pub && m.order === orderOf(pub.frontmatter)) {
      if (pub.frontmatter.order === undefined) delete fm.order;
      else fm.order = pub.frontmatter.order;
    }
    const body = cur?.body ?? pub?.body ?? "";
    const images = cur?.images;
    if (pub && cur?.op !== "add" && !images?.length && body === pub.body && stable(fm) === stable(pub.frontmatter)) {
      next = unstage(next, stageKey(m.team, m.slug));
      continue;
    }
    next = stageSave(next, { slug: m.slug, ...(m.team ? { team: m.team } : {}), title: m.title, frontmatter: fm, body, ...(images?.length ? { images } : {}) }, !!pub && cur?.op !== "add", pub?.fingerprint);
  }
  return next;
}
