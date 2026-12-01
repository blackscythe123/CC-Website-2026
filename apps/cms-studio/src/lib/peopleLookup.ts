// Server side of the shared name lookup: validate the logins, then read each public GitHub profile with the
// signed-in user's own token (never anything else), a few at a time, remembering answers for a while.
import { mapWithConcurrency, GITHUB_FANOUT_LIMIT } from "@/lib/concurrency";
import { TtlCache } from "@/lib/ttlCache";
import type { BatchResult, PersonInfo } from "@/lib/peopleDirectory";

export const MAX_LOOKUP_LOGINS = 60;
const LOGIN_RE = /^[a-z0-9_-]{1,39}$/;

/** The distinct, valid logins from an untrusted request body (lower case, no "@"), at most MAX_LOOKUP_LOGINS. */
export function parseLookupLogins(body: unknown): string[] {
  const raw = body && typeof body === "object" ? (body as { logins?: unknown }).logins : undefined;
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const login = item.replace(/^@/, "").trim().toLowerCase();
    if (LOGIN_RE.test(login) && !out.includes(login)) out.push(login);
    if (out.length >= MAX_LOOKUP_LOGINS) break;
  }
  return out;
}

export type ProfileFetcher = (login: string) => Promise<{ name?: string | null; avatar_url?: string | null } | "not_found">;

const profileCache = new TtlCache<PersonInfo | null>(10 * 60 * 1000, 2000);

/** Name and avatar per login. A login whose lookup failed (rate limit, outage) is left out so it is asked again later. */
export async function lookupProfiles(logins: string[], fetchProfile: ProfileFetcher, cacheKey = "", cache = profileCache): Promise<BatchResult> {
  const settled = await mapWithConcurrency(logins, GITHUB_FANOUT_LIMIT, async (login) => {
    try {
      const info = await cache.get(`${cacheKey}|${login}`, async () => {
        const p = await fetchProfile(login);
        if (p === "not_found") return null;
        const name = p.name?.trim();
        return name || p.avatar_url ? { name: name || undefined, avatarUrl: p.avatar_url || undefined } : null;
      });
      return [login, info] as const;
    } catch {
      return null;
    }
  });
  const out: BatchResult = {};
  for (const s of settled) if (s) out[s[0]] = s[1];
  return out;
}
