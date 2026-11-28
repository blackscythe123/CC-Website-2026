export type LeaderPerson = { name?: string; github?: string };
export type LeaderEntry = { login: string; role: string; displayName: string | null };

/**
 * Attach the CMS People name to each leader login (case-insensitive match on `github`).
 * `displayName` is null when there is no entry, or when the entry only repeats the @login,
 * so the caller can fall back to showing just "@login".
 */
export function resolveLeaders(
  leaders: { login: string; role: string }[],
  people: LeaderPerson[],
): LeaderEntry[] {
  const byGithub = new Map<string, string>();
  for (const p of people) {
    const gh = p.github?.trim().replace(/^@/, "").toLowerCase();
    const name = p.name?.trim();
    if (gh && name && !byGithub.has(gh)) byGithub.set(gh, name);
  }
  return leaders.map((l) => {
    const name = byGithub.get(l.login.toLowerCase());
    const isLogin = !name || name.replace(/^@/, "").toLowerCase() === l.login.toLowerCase();
    return { ...l, displayName: isLogin ? null : name! };
  });
}
