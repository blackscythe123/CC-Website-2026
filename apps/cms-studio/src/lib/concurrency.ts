/** How many GitHub requests one fan-out may have in flight at once (keeps clear of secondary rate limits). */
export const GITHUB_FANOUT_LIMIT = 6;

/** Like Promise.all(items.map(fn)) but with at most `limit` calls running at a time; keeps result order. */
export async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return results;
}
