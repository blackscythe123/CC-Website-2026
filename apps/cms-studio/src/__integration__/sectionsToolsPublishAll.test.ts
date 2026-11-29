import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";
import { publishSelected, type BatchCandidate, type PublishReply } from "@/components/sections/publishBatch";

// "Publish selected" drives the real publish route once per request, so every request keeps all its own checks.
// Seed roles (harness): ai-ml Head h1.
let w: World;
const event = (title: string) => ({ title, date: "2026-12-02", time: "17:30", venue: "Main hall", kind: "community", summary: "A club event." });
const save = (slug: string) =>
  w.call("h1", "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "events" }, mode: "save", slug, frontmatter: event(slug), body: "Details.", create: true } });
const send = async (c: BatchCandidate): Promise<PublishReply> => {
  const r = await w.call("h1", "POST", "/api/sections/publish", { pullNumber: c.pullNumber, expectedHeadSha: c.headSha });
  return { ok: r.status === 200, status: r.status, data: r.json };
};
const candidate = (pull: number, label: string, ci: BatchCandidate["ci"] = "ready"): BatchCandidate => ({
  pullNumber: pull,
  headSha: w.fake.headSha(pull),
  ci,
  check: { ok: true },
  createdAt: `2026-12-0${pull % 9}T00:00:00Z`,
  label,
});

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

describe("publish selected through the real publish route", () => {
  it("publishes_two_ready_requests_one_after_another_and_both_land_on_main", async () => {
    const a = await save("alpha");
    const b = await save("beta");
    const before = w.fake.history("main").length;
    const results = await publishSelected([candidate(a.json.pullNumber, "alpha"), candidate(b.json.pullNumber, "beta")], [a.json.pullNumber, b.json.pullNumber], send);
    expect(results.map((r) => r.outcome)).toEqual(["published", "published"]);
    expect(w.fake.history("main").length).toBe(before + 2);
  });

  it("a_request_whose_site_checks_are_still_running_is_refused_by_the_server_and_the_others_still_publish", async () => {
    const a = await save("alpha");
    const b = await save("beta");
    w.fake.ciStatus.set(w.fake.headSha(a.json.pullNumber), "in_progress");
    const results = await publishSelected([candidate(a.json.pullNumber, "alpha"), candidate(b.json.pullNumber, "beta")], [a.json.pullNumber, b.json.pullNumber], send);
    expect(results.map((r) => [r.pullNumber, r.outcome])).toEqual([
      [a.json.pullNumber, "waiting"],
      [b.json.pullNumber, "published"],
    ]);
  });

  it("a_request_that_changed_since_the_list_was_loaded_fails_with_its_own_message", async () => {
    const a = await save("alpha");
    const stale: BatchCandidate = { ...candidate(a.json.pullNumber, "alpha"), headSha: "0".repeat(40) };
    const results = await publishSelected([stale], [a.json.pullNumber], send);
    expect(results[0].outcome).toBe("failed");
    expect(results[0].message).toMatch(/changed/i);
  });

  it("a_person_without_access_gets_a_failed_result_not_a_publish", async () => {
    const a = await save("alpha");
    const other = async (c: BatchCandidate): Promise<PublishReply> => {
      const r = await w.call("h2", "POST", "/api/sections/publish", { pullNumber: c.pullNumber, expectedHeadSha: c.headSha });
      return { ok: r.status === 200, status: r.status, data: r.json };
    };
    const results = await publishSelected([candidate(a.json.pullNumber, "alpha")], [a.json.pullNumber], other);
    expect(results[0].outcome).toBe("failed");
  });
});
