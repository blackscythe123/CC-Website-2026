import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeWorld, type World } from "./harness";
import * as checksRoute from "@/app/api/posts/checks/route";
import { checksCache } from "@/lib/checksCache";
import { TtlCache } from "@/lib/ttlCache";

// The "waiting for site checks" chip polls /api/posts/checks (2026-11-29, owner rule: polling must stay cheap).
let w: World;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  checksCache.clear();
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function checks(login: string | null) {
  const req = new NextRequest("http://localhost:3001/api/posts/checks", { headers: login ? { authorization: `Bearer ${w.fake.tokenFor(login)}` } : {} });
  const res = await checksRoute.GET(req);
  return { status: res.status, json: (await res.json()) as any };
}
const event = { title: "Talk", date: "2026-12-02", time: "17:30", venue: "Main hall", kind: "community", summary: "A club event." };
const sectionRequest = (login: string) =>
  w.call(login, "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "events" }, mode: "save", slug: "talk", frontmatter: event, body: "Details.", create: true } });
/** GitHub calls other than the sign-in check (GET /user) that every request makes. */
const work = () => w.fake.requests((r) => !(r.method === "GET" && r.path === "/user")).length;
const pullListCalls = () => w.fake.requests((r) => r.method === "GET" && /\/pulls$/.test(r.path)).length;
const fileListCalls = () => w.fake.requests((r) => r.method === "GET" && /\/pulls\/\d+\/files$/.test(r.path));

describe("the checks watcher is cheap to poll", () => {
  it("a_second_read_inside_the_cache_window_makes_no_github_calls", async () => {
    await w.submit("m1", { vertical: "ai-ml" });
    expect((await sectionRequest("sa1")).status).toBe(200);
    const first = await checks("sa1");
    expect(first.status).toBe(200);
    expect(first.json.items.map((i: any) => i.kind).sort()).toEqual(["article", "section"]);
    const calls = work();
    const second = await checks("sa1");
    expect(second.json).toEqual(first.json);
    expect(work()).toBe(calls);
  });

  it("each_person_has_their_own_cache_entry", async () => {
    await w.submit("m1", { vertical: "ai-ml" });
    const a = await checks("m1");
    const calls = work();
    const b = await checks("h1");
    expect(work()).toBeGreaterThan(calls);
    expect(a.json.items[0].mine).toBe(true);
    expect(b.json.items[0].mine).toBe(false);
  });

  it("one_pull_request_list_serves_the_article_track_and_section_watchers", async () => {
    await w.submit("m1", { vertical: "ai-ml" });
    await sectionRequest("sa1");
    const before = pullListCalls();
    await checks("sa1");
    expect(pullListCalls() - before).toBe(1);
  });

  it("a_section_request_for_a_scope_the_user_can_never_see_gets_no_file_list_read", async () => {
    const r = await sectionRequest("sa1");
    const pull = r.json.pullNumber;
    const before = fileListCalls().length;
    const outsider = await checks("m1"); // a plain Member with no grant for ai-ml sections
    expect(outsider.json.items).toEqual([]);
    expect(fileListCalls().length).toBe(before);
    const head = await checks("h1");
    expect(head.json.items.map((i: any) => i.pullNumber)).toEqual([pull]);
    expect(fileListCalls().length).toBeGreaterThan(before);
  });

  it("a_signed_out_read_is_a_401", async () => {
    expect((await checks(null)).status).toBe(401);
  });
});

describe("TtlCache", () => {
  it("expires_old_entries_evicts_the_oldest_beyond_the_limit_and_never_keeps_a_failure", async () => {
    let t = 0;
    const c = new TtlCache<number>(1000, 2, () => t);
    let loads = 0;
    const load = () => Promise.resolve(++loads);
    expect(await c.get("a", load)).toBe(1);
    expect(await c.get("a", load)).toBe(1);
    t = 1500;
    expect(await c.get("a", load)).toBe(2);
    await c.get("b", load);
    await c.get("c", load);
    expect(c.size).toBe(2);
    await expect(c.get("bad", () => Promise.reject(new Error("x")))).rejects.toThrow();
    expect(await c.get("bad", () => Promise.resolve(99))).toBe(99);
  });
});
