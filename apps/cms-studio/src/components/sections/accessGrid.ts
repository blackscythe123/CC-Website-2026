// The "people by sections" grid view of section access. It edits the very same draft object as the list view
// ({ [sectionType]: [logins] }), so there is one Save access and one commit. Pure; see accessGrid.test.ts.

export type AccessDraft = Record<string, string[]>;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Whether `login` may edit `type` in the draft (letter case ignored). */
export function hasAccess(draft: AccessDraft, type: string, login: string): boolean {
  return (draft[type] ?? []).some((x) => same(x, login));
}

/** The draft with one checkbox changed. Never changes the other cells and never adds a person twice. */
export function setAccess(draft: AccessDraft, type: string, login: string, on: boolean): AccessDraft {
  const list = draft[type] ?? [];
  if (on) return hasAccess(draft, type, login) ? draft : { ...draft, [type]: [...list, login] };
  if (!hasAccess(draft, type, login)) return draft;
  return { ...draft, [type]: list.filter((x) => !same(x, login)) };
}

/** Tick or clear a whole row (one person, every section). */
export function setPersonAccess(draft: AccessDraft, types: readonly string[], login: string, on: boolean): AccessDraft {
  return types.reduce((d, t) => setAccess(d, t, login, on), draft);
}

/** Tick or clear a whole column (one section, every listed person). */
export function setSectionAccess(draft: AccessDraft, type: string, logins: readonly string[], on: boolean): AccessDraft {
  return logins.reduce((d, l) => setAccess(d, type, l, on), draft);
}

/** True when every person in `logins` has access to `type`. */
export function everyoneHas(draft: AccessDraft, type: string, logins: readonly string[]): boolean {
  return logins.length > 0 && logins.every((l) => hasAccess(draft, type, l));
}

/**
 * Logins that have access in the draft but are not in the grid's people (for example someone who left the
 * vertical). The grid keeps them visible as extra rows so a save never silently drops them.
 */
export function strayLogins(draft: AccessDraft, types: readonly string[], people: readonly { login: string }[]): string[] {
  const known = new Set(people.map((p) => p.login.toLowerCase()));
  const out: string[] = [];
  for (const t of types)
    for (const l of draft[t] ?? []) if (!known.has(l.toLowerCase()) && !out.some((x) => same(x, l))) out.push(l);
  return out;
}
