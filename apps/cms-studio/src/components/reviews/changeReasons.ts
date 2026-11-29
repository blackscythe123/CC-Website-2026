/** Ready-made "request changes" reasons, plus the person's own last few (kept in this browser only). */
export const REASON_TEMPLATES: readonly string[] = [
  "Please add a cover image.",
  "Please fix the formatting (headings, lists and code blocks).",
  "Please add sources or links for your claims.",
  "Please shorten the summary.",
];

export const RECENT_REASONS_KEY = "cms-recent-change-reasons";
export const MAX_RECENT_REASONS = 5;

/** Newest first, no duplicates (ignoring case and spacing), at most five, nothing blank. */
export function rememberReason(list: readonly string[], reason: string): string[] {
  const clean = reason.trim();
  if (!clean) return [...list].slice(0, MAX_RECENT_REASONS);
  const key = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  return [clean, ...list.filter((r) => key(r) !== key(clean))].slice(0, MAX_RECENT_REASONS);
}

/** Putting a template into the box: replaces an empty box, otherwise adds it on a new line (never twice). */
export function applyReasonText(current: string, text: string): string {
  if (!current.trim()) return text;
  if (current.includes(text)) return current;
  return `${current.replace(/\s+$/, "")}\n${text}`;
}

export function parseRecent(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, MAX_RECENT_REASONS) : [];
  } catch {
    return [];
  }
}

type ReasonStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** One list per person: a shared browser must not show one reviewer's saved feedback to the next. */
export function recentReasonsKey(login: string): string {
  return `${RECENT_REASONS_KEY}:${login.trim().toLowerCase()}`;
}

export function loadRecentReasons(login: string, storage?: ReasonStorage): string[] {
  try {
    return parseRecent((storage ?? localStorage).getItem(recentReasonsKey(login)));
  } catch {
    return [];
  }
}

export function saveRecentReason(login: string, reason: string, storage?: ReasonStorage): string[] {
  const next = rememberReason(loadRecentReasons(login, storage), reason);
  try {
    (storage ?? localStorage).setItem(recentReasonsKey(login), JSON.stringify(next));
  } catch {
    // storage unavailable: the reason is simply not remembered
  }
  return next;
}

/** Sign out: forget this person's saved reasons (and the older list that had no owner) on this device. */
export function clearRecentReasons(login: string, storage?: ReasonStorage): void {
  try {
    const s = storage ?? localStorage;
    s.removeItem(recentReasonsKey(login));
    s.removeItem(RECENT_REASONS_KEY);
  } catch {
    // nothing to clear
  }
}
