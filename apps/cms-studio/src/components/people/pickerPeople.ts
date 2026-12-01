/** Who a person picker offers, and in what order (owner decision 2026-12-02): Heads first, then Deputies,
 * then Members, then PR Heads; each person once (their highest role), with every vertical they belong to. */
export type PickerRole = "Head" | "Deputy" | "Member" | "PR Head";
export interface PickerPerson {
  login: string;
  role: PickerRole;
  verticals: string[];
}

export const ROLE_ORDER: PickerRole[] = ["Head", "Deputy", "Member", "PR Head"];

type Roles = {
  vertical_heads?: Record<string, string[]>;
  deputies?: Record<string, string[]>;
  members?: Record<string, string[]>;
  pr_heads?: string[];
};

/** Everyone in roles.json who can be given a club section (Superadmins and Office Bearers already have access). */
export function clubPickerPeople(roles: Roles, skip: string[] = []): PickerPerson[] {
  const rows: { login: string; role: PickerRole; vertical?: string }[] = [];
  const add = (map: Record<string, string[]> | undefined, role: PickerRole) => {
    for (const [vertical, logins] of Object.entries(map || {})) for (const login of logins || []) rows.push({ login, role, vertical });
  };
  add(roles.vertical_heads, "Head");
  add(roles.deputies, "Deputy");
  add(roles.members, "Member");
  for (const login of roles.pr_heads || []) rows.push({ login, role: "PR Head" });
  return orderPeople(rows, skip);
}

/** Merge rows into one entry per login (highest role, all verticals) and sort by role, then name. */
export function orderPeople(rows: { login: string; role: string; vertical?: string }[], skip: string[] = []): PickerPerson[] {
  const skipped = new Set(skip.map((s) => s.toLowerCase()));
  const byLogin = new Map<string, PickerPerson>();
  const rank = (r: string) => {
    const i = ROLE_ORDER.indexOf(r as PickerRole);
    return i < 0 ? ROLE_ORDER.length : i;
  };
  for (const row of rows) {
    const key = row.login.toLowerCase();
    if (!key || skipped.has(key)) continue;
    const seen = byLogin.get(key);
    if (!seen) {
      byLogin.set(key, { login: row.login, role: row.role as PickerRole, verticals: row.vertical ? [row.vertical] : [] });
      continue;
    }
    if (rank(row.role) < rank(seen.role)) seen.role = row.role as PickerRole;
    if (row.vertical && !seen.verticals.includes(row.vertical)) seen.verticals.push(row.vertical);
  }
  return [...byLogin.values()].sort((a, b) => rank(a.role) - rank(b.role) || a.login.localeCompare(b.login, "en", { sensitivity: "base" }));
}

/** Filter by a typed search over login, display name, role and vertical. */
export function matchPeople(people: PickerPerson[], query: string, names: Record<string, string> = {}, verticalName: (v: string) => string = (v) => v): PickerPerson[] {
  const q = query.trim().toLowerCase().replace(/^@/, "");
  if (!q) return people;
  return people.filter((p) =>
    [p.login, names[p.login.toLowerCase()] || "", p.role, ...p.verticals.map(verticalName)].some((s) => s.toLowerCase().includes(q))
  );
}
