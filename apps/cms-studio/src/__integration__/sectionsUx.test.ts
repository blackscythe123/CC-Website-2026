import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";

// UX consistency (2026-11-29): publish refusals carry a stable code the screen branches on, and the PR Heads are
// saved as one staged list (like section access). Seed roles: superadmins sa1, sa2; ai-ml Head h1.
let w: World;
const event = {
  title: "Orientation",
  date: "2026-12-02",
  time: "17:30",
  venue: "Main hall",
  kind: "community",
  summary: "Meet the AI / ML vertical.",
};
const save = () =>
  w.call("h1", "POST", "/api/sections", {
    change: { target: { scope: "ai-ml", type: "events" }, mode: "save", slug: "orientation", frontmatter: event, body: "Bring a laptop.", create: true },
  });
const publish = (pull: number, sha: string) => w.call("h1", "POST", "/api/sections/publish", { pullNumber: pull, expectedHeadSha: sha });
const setHeads = (login: string, prHeads: unknown) => w.call(login, "POST", "/api/sections/editors", { action: "set", prHeads });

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

describe("sections: publish refusals carry a stable code", () => {
  it("publish_reports_ci_waiting_ci_failed_and_stale_as_codes", async () => {
    const r = await save();
    const sha = r.json.headSha as string;
    w.fake.ciStatus.set(sha, "in_progress");
    const waiting = await publish(r.json.pullNumber, sha);
    expect(waiting.status).toBe(409);
    expect(waiting.json.code).toBe("ci-waiting");
    w.fake.ciStatus.set(sha, "failure");
    expect((await publish(r.json.pullNumber, sha)).json.code).toBe("ci-failed");
    const stale = await publish(r.json.pullNumber, "0".repeat(40));
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe("stale");
    w.fake.ciStatus.set(sha, "success");
    const ok = await publish(r.json.pullNumber, sha);
    expect(ok.status).toBe(200);
    expect(ok.json.code).toBeUndefined();
  });
});

describe("sections: the whole PR Heads list is saved at once", () => {
  it("pr_heads_are_saved_as_one_list_and_an_unchanged_list_writes_nothing", async () => {
    const r = await setHeads("sa1", ["m1", "m2"]);
    expect(r.status).toBe(200);
    expect(w.rolesOnMain().pr_heads).toEqual(["m1", "m2"]);
    expect(w.fake.history("main")[0].message).toMatch(/^chore\(governance\): update pr heads by @sa1/);
    const tip = w.mainTip();
    const again = await setHeads("sa1", ["M2", "m1"]);
    expect(again.json.message).toBe("No change.");
    expect(w.mainTip()).toBe(tip);
    expect((await setHeads("sa1", [])).status).toBe(200);
    expect(w.rolesOnMain().pr_heads || []).toEqual([]);
  });

  it("only_a_superadmin_can_save_pr_heads_and_every_name_is_checked", async () => {
    expect((await setHeads("h1", ["m1"])).status).toBe(403);
    expect((await setHeads("sa1", ["not a login!"])).status).toBe(400);
    expect((await setHeads("sa1", [5])).status).toBe(400);
    expect((await setHeads("sa1", Array.from({ length: 51 }, (_, i) => `u${i}`))).status).toBe(400);
  });
});
