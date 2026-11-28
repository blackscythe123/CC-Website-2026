import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_STALE_ROLES_MS, RolesUnavailableError, getLiveClubRoles, normalizeClubRoles, setCachedRoles } from "@/lib/roles";

describe("roles served while GitHub is unreachable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", () => Promise.reject(new Error("network down")));
    setCachedRoles(normalizeClubRoles({ superadmins: ["sa1"] }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("the last good roles are served for a while but not forever (capped staleness)", async () => {
    vi.advanceTimersByTime(60_000);
    expect((await getLiveClubRoles()).superadmins).toEqual(["sa1"]);
    vi.advanceTimersByTime(MAX_STALE_ROLES_MS);
    await expect(getLiveClubRoles()).rejects.toBeInstanceOf(RolesUnavailableError);
  });
});
