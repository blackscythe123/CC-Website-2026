import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";

let w: World;
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a role change that changes nothing is reported as a no-op, not as saved", () => {
  it("assigning_a_role_someone_already_has_returns_noop_and_writes_nothing", async () => {
    const before = w.mainTip();
    const r = await w.roles("h1", { action: "assign", targetUsername: "m1", role: "member", vertical: "ai-ml" });
    expect(r.status).toBe(200);
    expect(r.json.noop).toBe(true);
    expect(r.json.message).toContain("already has that role");
    expect(w.mainTip()).toBe(before);
  });

  it("removing_a_role_someone_never_had_returns_noop_and_a_real_change_does_not", async () => {
    const r = await w.roles("h1", { action: "remove", targetUsername: "m1", role: "deputy", vertical: "ai-ml" });
    expect(r.json.noop).toBe(true);
    const real = await w.roles("h1", { action: "assign", targetUsername: "x1", role: "member", vertical: "ai-ml" });
    expect(real.json.noop).toBeUndefined();
  });
});
