import { TtlCache } from "./ttlCache";

/** One answer per person for 45 seconds, so tabs, focus re-reads and several people don't each walk every open request. */
export const CHECKS_CACHE_MS = 45_000;
export const checksCache = new TtlCache<unknown[]>(CHECKS_CACHE_MS, 200);
