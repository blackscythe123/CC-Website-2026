"use client";

import { useEffect, useState } from "react";
import type { TagEntry } from "@/lib/tagSuggestions";

let loaded: Promise<TagEntry[]> | null = null;

/** The tags published posts use, fetched once per page load. Suggestions simply stay empty if it can't load. */
export function useTagIndex(enabled: boolean): TagEntry[] {
  const [index, setIndex] = useState<TagEntry[]>([]);
  useEffect(() => {
    if (!enabled) return;
    loaded ??= fetch("/api/posts/tags")
      .then((r) => (r.ok ? r.json() : { tags: [] }))
      .then((d) => (Array.isArray(d.tags) ? (d.tags as TagEntry[]) : []))
      .catch(() => {
        loaded = null;
        return [];
      });
    let cancelled = false;
    void loaded.then((t) => !cancelled && setIndex(t));
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return index;
}
