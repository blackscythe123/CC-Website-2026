/**
 * Which open overlay is on top. Only the topmost handles Escape, and the page scroll is locked while any
 * overlay is open and restored only when the last one closes (in any closing order).
 */
export function createOverlayStack(lock: () => () => void) {
  const ids: number[] = [];
  let next = 1;
  let unlock: (() => void) | null = null;
  return {
    open(): number {
      const id = next++;
      if (ids.length === 0) unlock = lock();
      ids.push(id);
      return id;
    },
    close(id: number) {
      const i = ids.indexOf(id);
      if (i === -1) return;
      ids.splice(i, 1);
      if (ids.length === 0 && unlock) {
        unlock();
        unlock = null;
      }
    },
    isTop: (id: number) => ids.length > 0 && ids[ids.length - 1] === id,
    get size() {
      return ids.length;
    },
  };
}
