// One shared, cached way to turn a GitHub login into a real name. Screens ask for logins as they render; this
// collects them into one batched request, remembers the answers for the session and tells subscribers when
// something new arrived. No database: the answers come from GitHub profiles through /api/people-lookup.

export interface PersonInfo {
  name?: string;
  avatarUrl?: string;
}

/** `null` for a login means "looked up, nothing known" (not a GitHub account, or no public name). */
export type BatchResult = Record<string, PersonInfo | null>;

export const LOOKUP_BATCH_SIZE = 40;
export const LOOKUP_DELAY_MS = 25;
export const LOOKUP_RETRY_MS = 60_000;

const keyOf = (login: string) => login.replace(/^@/, "").trim().toLowerCase();

/** The real name to show next to a login, or undefined when we only know the login (a name equal to the login adds nothing). */
export function shownName(login: string, info: PersonInfo | null | undefined): string | undefined {
  const name = info?.name?.trim();
  return name && name.toLowerCase() !== keyOf(login) ? name : undefined;
}

export interface PeopleDirectory {
  /** What is known about a login: info, null (looked up, nothing known) or undefined (not known yet). */
  get(login: string): PersonInfo | null | undefined;
  /** Ask for a login. Cheap to call on every render: known, pending and recently failed logins are skipped. */
  request(login: string): void;
  /** Record what a screen already knows (for example an applicant's name). Never overwrites a looked-up name. */
  seed(login: string, info: PersonInfo): void;
  subscribe(listener: () => void): () => void;
}

export function createPeopleDirectory(
  fetchBatch: (logins: string[]) => Promise<BatchResult>,
  opts: { now?: () => number; schedule?: (run: () => void) => void; batchSize?: number } = {}
): PeopleDirectory {
  const now = opts.now ?? Date.now;
  const schedule = opts.schedule ?? ((run: () => void) => void setTimeout(run, LOOKUP_DELAY_MS));
  const batchSize = opts.batchSize ?? LOOKUP_BATCH_SIZE;
  const known = new Map<string, PersonInfo | null>();
  const looked = new Set<string>();
  const inFlight = new Set<string>();
  const failedAt = new Map<string, number>();
  let queue: string[] = [];
  let scheduled = false;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const flush = async () => {
    scheduled = false;
    const logins = queue;
    queue = [];
    for (let i = 0; i < logins.length; i += batchSize) {
      const chunk = logins.slice(i, i + batchSize);
      chunk.forEach((l) => inFlight.add(l));
      try {
        const result = await fetchBatch(chunk);
        for (const l of chunk) {
          const info = result[l] ?? null;
          looked.add(l);
          // A lookup that found nothing must not wipe a name a screen seeded.
          if (info || !known.get(l)) known.set(l, info);
        }
      } catch {
        chunk.forEach((l) => failedAt.set(l, now()));
      } finally {
        chunk.forEach((l) => inFlight.delete(l));
      }
      emit();
    }
  };

  return {
    get: (login) => known.get(keyOf(login)),
    request(login) {
      const k = keyOf(login);
      if (!k || looked.has(k) || inFlight.has(k) || queue.includes(k)) return;
      const failed = failedAt.get(k);
      if (failed !== undefined && now() - failed < LOOKUP_RETRY_MS) return;
      queue.push(k);
      if (!scheduled) {
        scheduled = true;
        schedule(() => void flush());
      }
    },
    seed(login, info) {
      const k = keyOf(login);
      if (!k || !info.name) return;
      const current = known.get(k);
      if (current?.name) return;
      known.set(k, { ...current, ...info });
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
