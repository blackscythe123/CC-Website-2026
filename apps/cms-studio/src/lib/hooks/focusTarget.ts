/**
 * Where focus should go inside a dialog: the marked autofocus element if it can still take focus, else the
 * first enabled focusable, else the panel itself (so focus never falls to the page behind).
 */
export function pickFocusTarget<T>(o: { autofocus: T | null; focusables: T[]; panel: T; usable: (el: T) => boolean }): T {
  if (o.autofocus && o.usable(o.autofocus)) return o.autofocus;
  return o.focusables.find(o.usable) ?? o.panel;
}

/** Focus is lost when it sits on the page behind the dialog or on nothing (body). */
export function focusIsLost(active: unknown, body: unknown, insidePanel: boolean): boolean {
  return !active || active === body || !insidePanel;
}
