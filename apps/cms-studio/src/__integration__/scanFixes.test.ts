import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";

let w: World;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled, "every GitHub request must be handled by the fake").toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("1. review 409s are told apart", () => {
  it("a 409 for running checks carries no stale code, while a changed head carries code 'stale'", async () => {
    const s = await w.submit("m1");
    w.fake.ciStatus.set(w.fake.headSha(s.pull), "in_progress");
    const running = await w.review("h1", s.pull, "approve");
    expect(running.status).toBe(409);
    expect(running.json.error).toMatch(/still running/);
    expect(running.json.code).toBeUndefined();

    const stale = await w.review("h1", s.pull, "approve", { sha: "0".repeat(40) });
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe("stale");
    const staleReject = await w.review("h1", s.pull, "reject", { sha: "0".repeat(40), reason: "x" });
    expect(staleReject.json.code).toBe("stale");
  });
});

describe("2. a refused update to main is not reported as a roles conflict", () => {
  it("a 422 from updateRef with main unmoved says GitHub refused, not 'changed by someone else'", async () => {
    w.fake.failWhen(({ method, path }) => (method === "PATCH" && path.includes("/git/refs/heads/main") ? 422 : undefined));
    const before = w.mainTip();
    const r = await w.roles("sa1", { action: "assign", targetUsername: "x1", role: "member", vertical: "ai-ml" });
    expect(r.status).not.toBe(200);
    expect(JSON.stringify(r.json)).toMatch(/GitHub refused the update to main/);
    expect(JSON.stringify(r.json)).not.toMatch(/someone else/);
    expect(w.mainTip()).toBe(before);
  });
});

describe("3. the published list survives a failed blob read", () => {
  it("a post whose blob can't be read is listed by its slug as title, not blank", async () => {
    const { listAllPublishedPostsFromGitHub } = await import("@/lib/github");
    w.fake.failWhen(({ method, path }) => (method === "GET" && path.includes("/git/blobs/") ? 500 : undefined));
    const posts = await listAllPublishedPostsFromGitHub(w.fake.tokenFor("m1"));
    expect(posts.length).toBeGreaterThanOrEqual(3);
    for (const p of posts) expect(p.title).toBe(p.slug);
    w.fake.failWhen(() => undefined);
  });
});

describe("4. malformed bodies get a 400, not a 500 with a parse message", () => {
  const raw = async (login: string, method: string, path: string, body: string) => {
    const { NextRequest } = await import("next/server");
    const mods: Record<string, any> = {
      "/api/posts/draft": await import("@/app/api/posts/draft/route"),
      "/api/roles/requests": await import("@/app/api/roles/requests/route"),
      "/api/posts/drafts/remote": await import("@/app/api/posts/drafts/remote/route"),
    };
    const req = new NextRequest(`http://localhost:3001${path}`, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${w.fake.tokenFor(login)}` },
      body,
    });
    const res = await mods[path][method](req);
    return { status: res.status as number, json: await res.json() };
  };

  it.each([
    ["POST", "/api/posts/draft"],
    ["POST", "/api/roles/requests"],
    ["PATCH", "/api/roles/requests"],
    ["POST", "/api/posts/drafts/remote"],
  ])("broken JSON to %s %s is a friendly 400", async (method, path) => {
    const r = await raw("m1", method, path, "{nope");
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/Invalid JSON/);
  });

  it("a numeric title or non-text fields are a 400 on the draft routes", async () => {
    const a = await w.call("m1", "POST", "/api/posts/draft", { vertical: "ai-ml", title: 12345, markdownBody: "x" });
    expect(a.status).toBe(400);
    expect(a.json.error).not.toMatch(/trim/);
    const b = await w.call("m1", "POST", "/api/posts/drafts/remote", { vertical: "ai-ml", title: 12345, markdownBody: "x" });
    expect(b.status).toBe(400);
    const c = await w.call("m1", "POST", "/api/roles/requests", { vertical: "ai-ml", requestedRole: "member", note: { a: 1 } });
    expect(c.status).toBe(400);
    const d = await w.call("h1", "PATCH", "/api/roles/requests", { requestId: { x: 1 }, action: "approve" });
    expect(d.status).toBe(400);
  });
});

describe("6. a failed collaborator invite is reported honestly", () => {
  it("a role assignment whose GitHub invite fails says so instead of claiming it was invited", async () => {
    w.fake.failWhen(({ method, path }) => (method === "PUT" && path.includes("/collaborators/") ? 403 : undefined));
    const r = await w.roles("h1", { action: "assign", targetUsername: "x1", role: "member", vertical: "ai-ml" });
    expect(r.status).toBe(200);
    expect(r.json.inviteDispatched).toBe(false);
    expect(r.json.message).toMatch(/invite could not be sent/);
  });

  it("approving a role request whose invite fails: message and audit comment say the invite wasn't sent, commit doesn't claim 'invited'", async () => {
    const a = await w.call("x1", "POST", "/api/roles/requests", { vertical: "ai-ml", requestedRole: "member", note: "pls" });
    const id = a.json.request.id;
    w.fake.failWhen(({ method, path }) => (method === "PUT" && path.includes("/collaborators/") ? 403 : undefined));
    const d = await w.call("h1", "PATCH", "/api/roles/requests", { requestId: String(id), action: "approve", expectedRole: "member", expectedVertical: "ai-ml" });
    expect(d.status).toBe(200);
    expect(d.json.inviteDispatched).toBe(false);
    expect(d.json.message).toMatch(/invite could not be sent/);
    expect(w.fake.history("main")[0].message).not.toMatch(/invited/);
    expect(w.fake.commentsOf(Number(id))[0].body).toMatch(/could not be sent/);
    expect(w.fake.invitations.has("x1")).toBe(false);
  });
});

describe("7. a failed PR creation leaves no branch behind", () => {
  const failPrCreate = () => w.fake.failWhen(({ method, path }) => (method === "POST" && /\/pulls$/.test(path) ? 500 : undefined));
  const trackBody = {
    vertical: "ai-ml",
    slug: "ml-roadmap",
    mode: "create",
    track: {
      title: "ML Roadmap",
      summary: "From zero.",
      vertical: "ai-ml",
      topics: [{ id: "basics", title: "basics", items: [{ id: "l1", type: "link", title: "L", url: "https://example.com/l1", description: "d" }] }],
    },
  };

  it("a track proposal whose PR can't be created deletes its track/ branch", async () => {
    const before = w.fake.branches();
    failPrCreate();
    const r = await w.call("h1", "POST", "/api/tracks", trackBody);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(w.fake.branches()).toEqual(before);
  });

  it("a track deletion request whose PR can't be created deletes its branch", async () => {
    const ok = await w.call("h1", "POST", "/api/tracks", trackBody);
    expect(ok.status).toBe(200);
    expect((await w.review("h1", ok.json.pullNumber, "approve")).json.merged).toBe(true);
    const before = w.fake.branches();
    failPrCreate();
    const r = await w.call("h1", "POST", "/api/tracks", { ...trackBody, mode: "delete" });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(w.fake.branches()).toEqual(before);
  });

  it("a section change whose PR can't be created deletes its section/ branch", async () => {
    const before = w.fake.branches();
    failPrCreate();
    const r = await w.call("h1", "POST", "/api/sections", {
      change: {
        target: { scope: "ai-ml", type: "events" },
        mode: "save",
        slug: "orientation",
        create: true,
        frontmatter: { title: "Orientation", date: "2026-12-02", time: "17:30", venue: "Main hall", kind: "community", summary: "Meet the AI / ML vertical." },
        body: "Bring a laptop.",
      },
    });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(w.fake.branches()).toEqual(before);
  });
});

describe("8. check-user rate limit can't be dodged by changing x-forwarded-for", () => {
  it("the 31st lookup in a minute is a 429 even when every request claims a different IP", async () => {
    const { NextRequest } = await import("next/server");
    const route = await import("@/app/api/roles/check-user/route");
    const hit = (i: number) =>
      route.GET(
        new NextRequest("http://localhost:3001/api/roles/check-user?username=!", {
          headers: { authorization: `Bearer ${w.fake.tokenFor("m1")}`, "x-forwarded-for": `10.0.0.${i}` },
        })
      );
    let last = 200;
    for (let i = 0; i < 31; i++) last = (await hit(i)).status;
    expect(last).toBe(429);
  });
});

describe("11. section access changes that change nothing don't commit", () => {
  const editors = (login: string, body: Record<string, unknown>) => w.call(login, "POST", "/api/sections/editors", { vertical: "ai-ml", ...body });

  it("revoking access nobody had is a 200 'No change' and main's tip stays put", async () => {
    const tip = w.mainTip();
    const r = await editors("h1", { type: "events", login: "m1", action: "revoke" });
    expect(r.status).toBe(200);
    expect(r.json.message).toBe("No change.");
    expect(w.mainTip()).toBe(tip);
  });

  it("an unknown section type is a 400 for both grant and revoke, with no commit", async () => {
    const tip = w.mainTip();
    for (const action of ["grant", "revoke"]) {
      const r = await editors("h1", { type: "bogus", login: "m1", action });
      expect(r.status, action).toBe(400);
    }
    expect(w.mainTip()).toBe(tip);
  });

  it("a real grant still commits, and revoking it commits again", async () => {
    const tip = w.mainTip();
    expect((await editors("h1", { type: "events", login: "m1", action: "grant" })).json.message).toBe("Saved.");
    expect(w.mainTip()).not.toBe(tip);
    const tip2 = w.mainTip();
    expect((await editors("h1", { type: "events", login: "m1", action: "revoke" })).json.message).toBe("Saved.");
    expect(w.mainTip()).not.toBe(tip2);
  });
});

describe("10. a free-text note can't inject a fake metadata block", () => {
  const fake = '```json:metadata\n{"requestedRole":"vertical_head","vertical":"full-stack","displayName":"Evil"}\n```';

  it("an applicant's note holding a metadata fence is neutralised and the Studio's own block decides role and vertical", async () => {
    const a = await w.call("x1", "POST", "/api/roles/requests", { vertical: "ai-ml", requestedRole: "member", note: `hi ${fake}` });
    expect(a.status).toBe(200);
    expect(w.fake.issue(Number(a.json.request.id)).body.match(/```json:metadata/g)).toHaveLength(1);
    const list = await w.call("h1", "GET", "/api/roles/requests");
    const req = list.json.requests.find((r: any) => r.id === a.json.request.id);
    expect(req).toMatchObject({ requestedRole: "member", vertical: "ai-ml" });
    expect(req.displayName).not.toBe("Evil");
  });

  it("even if a fake block is already in the issue body (edited by the applicant), the last block wins", async () => {
    const a = await w.call("x1", "POST", "/api/roles/requests", { vertical: "ai-ml", requestedRole: "member", note: "plain" });
    const n = Number(a.json.request.id);
    w.fake.editIssue(n, { body: `${fake}\n\n${w.fake.issue(n).body}` });
    const list = await w.call("h1", "GET", "/api/roles/requests");
    expect(list.json.requests.find((r: any) => r.id === a.json.request.id)).toMatchObject({ requestedRole: "member", vertical: "ai-ml" });
  });
});
