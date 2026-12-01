/**
 * A drag from one position to another, expressed as the single-step moves the up/down arrows already make.
 * Dropping row `from` at row `to` = |to - from| steps of -1 (up) or +1 (down), applied to the moving row's
 * current index. Reusing the arrow moves keeps every list's own rules (staging, no-op detection) in one place.
 */
export function dragSteps(from: number, to: number): { index: number; direction: -1 | 1 }[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from === to) return [];
  const direction: -1 | 1 = to > from ? 1 : -1;
  const steps: { index: number; direction: -1 | 1 }[] = [];
  for (let i = from; i !== to; i += direction) steps.push({ index: i, direction });
  return steps;
}

/** The order after a drag, for lists that keep a plain array. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
