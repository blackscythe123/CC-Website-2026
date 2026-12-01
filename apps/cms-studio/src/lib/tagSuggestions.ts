import { MAX_TAG_LENGTH } from "@/lib/tags";

export interface TagEntry {
  /** The spelling most posts use. */
  tag: string;
  count: number;
  /** How many posts in each vertical use it. */
  byVertical: Record<string, number>;
}

/** Tags of published posts, merged case-insensitively into one entry each (most used spelling wins). */
export function buildTagIndex(posts: { vertical: string; tags?: unknown }[]): TagEntry[] {
  type Group = { spellings: Map<string, number>; count: number; byVertical: Record<string, number> };
  const groups = new Map<string, Group>();
  for (const post of posts) {
    if (!Array.isArray(post.tags)) continue;
    for (const raw of post.tags) {
      const tag = String(raw).trim();
      if (!tag || tag.length > MAX_TAG_LENGTH) continue;
      const key = tag.toLowerCase();
      const g: Group = groups.get(key) ?? { spellings: new Map(), count: 0, byVertical: {} };
      g.spellings.set(tag, (g.spellings.get(tag) ?? 0) + 1);
      g.count += 1;
      g.byVertical[post.vertical] = (g.byVertical[post.vertical] ?? 0) + 1;
      groups.set(key, g);
    }
  }
  return [...groups.values()]
    .map((g) => ({
      tag: [...g.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
      count: g.count,
      byVertical: g.byVertical,
    }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Existing tags to offer while typing: case-insensitive, tags starting with the text before tags containing it,
 * the chosen vertical's tags first inside each group, tags already on the post left out.
 */
export function suggestTags(index: TagEntry[], typed: string, current: string[], vertical: string, limit = 6): string[] {
  const q = typed.replace(/,/g, "").trim().replace(/^#/, "").trim().toLowerCase();
  const have = new Set(current.map((t) => t.toLowerCase()));
  const rank = (e: TagEntry) => {
    const t = e.tag.toLowerCase();
    if (q && !t.includes(q)) return null;
    const starts = q ? (t.startsWith(q) ? 0 : 1) : 0;
    return starts * 2 + (e.byVertical[vertical] ? 0 : 1);
  };
  return index
    .filter((e) => !have.has(e.tag.toLowerCase()))
    .map((e) => ({ e, r: rank(e) }))
    .filter((x): x is { e: TagEntry; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || (b.e.byVertical[vertical] ?? 0) - (a.e.byVertical[vertical] ?? 0) || b.e.count - a.e.count || a.e.tag.localeCompare(b.e.tag))
    .slice(0, limit)
    .map((x) => x.e.tag);
}

/** Typed text that matches an existing tag ignoring case becomes that tag's spelling ("Redis" for "redis"). */
export function existingSpelling(index: TagEntry[], raw: string): string {
  const q = raw.replace(/,/g, "").trim().replace(/^#/, "").trim().toLowerCase();
  return index.find((e) => e.tag.toLowerCase() === q)?.tag ?? raw;
}
