/** Numbers the learning track page shows, computed from the track itself (never invented). */
type Item = { id: string; type?: string; difficulty?: "easy" | "medium" | "hard" };
type Topic = { id: string; items?: Item[]; subtopics?: { id: string; items?: Item[] }[] };

export function trackStats(track: { topics: Topic[] }, placed: Record<string, unknown[]>) {
  const items = track.topics.flatMap((t) => [...(t.items || []), ...(t.subtopics || []).flatMap((s) => s.items || [])]);
  const placedCount = Object.values(placed).reduce((n, list) => n + list.length, 0);
  const difficulty = { easy: 0, medium: 0, hard: 0 };
  for (const it of items) if (it.difficulty) difficulty[it.difficulty]++;
  return {
    topics: track.topics.length,
    resources: items.length + placedCount,
    videos: items.filter((it) => it.type === "video").length,
    difficulty,
  };
}

/** The first row in reading order the reader hasn't ticked yet, or null when everything is done. */
export function nextUndone<T extends { id: string }>(order: T[], done: Set<string>): T | null {
  return order.find((row) => !done.has(row.id)) ?? null;
}
