import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import matter from "gray-matter";
import { makeWorld, PNG_B64, type World } from "./harness";
import { setCachedRoles } from "@/lib/roles";

// CMS-managed portal sections (docs/designs/vertical-sections.md v1.1). Seed roles (harness): superadmins sa1, sa2;
// ai-ml Head h1, Deputies d1 d2, Members m1 m2 d3; full-stack Head h2, Deputy d3. x1, x2 have no role.
let w: World;
const EVENT_PATH = "content/verticals/ai-ml/events/orientation.md";
const event = (over: Record<string, unknown> = {}) => ({
  title: "Orientation",
  date: "2026-12-02",
  time: "17:30",
  venue: "Main hall",
  kind: "community",
  summary: "Meet the AI / ML vertical.",
  ...over,
});
const target = (type: string, scope = "ai-ml", team?: string) => ({ scope, type, ...(team ? { team } : {}) });
const save = (login: string, o: { slug?: string; fm?: Record<string, unknown>; create?: boolean; type?: string; scope?: string; team?: string; body?: string } = {}) =>
  w.call(login, "POST", "/api/sections", {
    change: {
      target: target(o.type ?? "events", o.scope, o.team),
      mode: "save",
      slug: o.slug ?? "orientation",
      frontmatter: o.fm ?? event(),
      body: o.body ?? "Bring a laptop.",
      create: o.create ?? true,
    },
  });
const publish = (login: string, pull: number, sha?: string) =>
  w.call(login, "POST", "/api/sections/publish", { pullNumber: pull, expectedHeadSha: sha ?? w.fake.headSha(pull) });
const grant = (login: string, who: string, type = "events", action = "grant", vertical = "ai-ml") =>
  w.call(login, "POST", "/api/sections/editors", { vertical, type, login: who, action });
const lastMainMessage = () => w.fake.history("main")[0].message;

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

describe("sections: Head and Superadmin", () => {
  it("the Head adds an event and publishes it; main gets one squash commit with Published-by", async () => {
    const r = await save("h1");
    expect(r.status).toBe(200);
    expect(r.json.branch).toMatch(/^section\/ai-ml\/events-orientation-\d+$/);
    // the screen shows this before GitHub's open-PR list catches up (components/sections/reconcile.ts)
    expect(r.json.request).toMatchObject({ pullNumber: r.json.pullNumber, ci: "waiting", check: { ok: true, kind: "content", type: "events", status: "added" } });
    expect(w.fake.readText("main", EVENT_PATH)).toBeNull();
    const p = await publish("h1", r.json.pullNumber);
    expect(p.status).toBe(200);
    const text = w.fake.readText("main", EVENT_PATH)!;
    expect(matter(text).data).toMatchObject({ title: "Orientation", kind: "community", date: "2026-12-02" });
    const msg = lastMainMessage();
    expect(msg.split("\n")[0]).toBe(`feat(ai-ml): update events orientation (#${r.json.pullNumber})`);
    expect(msg).toContain("Authored-by: @h1 <h1@users.noreply.github.com>");
    expect(msg).toContain("Published-by: @h1 <h1@users.noreply.github.com> (vertical_head)");
    // Owner decision 2026-11-30: the commit names who pressed Publish plainly; the old name read as "edited by".
    expect(msg).not.toContain("Section-edited-by");
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("invalid content is refused before anything is written", async () => {
    const before = w.mainTip();
    const bad = await save("h1", { fm: event({ registrationUrl: "javascript:alert(1)" }) });
    expect(bad.status).toBe(400);
    expect(bad.json.error).toMatch(/https/);
    const extra = await save("h1", { fm: { ...event(), secret: "x" } });
    expect(extra.status).toBe(400);
    expect(w.fake.branches("section/")).toEqual([]);
    expect(w.mainTip()).toBe(before);
  });

  it("a Head has no power in another vertical; a Superadmin works everywhere", async () => {
    expect((await save("h2")).status).toBe(403);
    const r = await save("sa1");
    expect(r.status).toBe(200);
    expect((await publish("h2", r.json.pullNumber)).status).toBe(403);
    expect((await publish("sa1", r.json.pullNumber)).status).toBe(200);
    expect(lastMainMessage()).toContain("(superadmin)");
  });

  // Regression (PR #48): saving "Shown on the portal" with nothing switched on opened a request that changed nothing.
  it("a sections change that shows the same thing as before is refused", async () => {
    const cfg = (data: unknown) => w.call("h1", "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "sections" }, mode: "config", data } });
    const empty = await cfg({ version: 1, sections: [] });
    expect(empty.status).toBe(400);
    expect(empty.json.error).toMatch(/Nothing changed/);
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("only the Head or a Superadmin can switch sections on, and the config is validated", async () => {
    const cfg = (login: string, data: unknown) => w.call(login, "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "sections" }, mode: "config", data } });
    expect((await cfg("d1", { version: 1, sections: [{ type: "events" }] })).status).toBe(403);
    expect((await cfg("h1", { version: 1, sections: [{ type: "events" }, { type: "events" }] })).status).toBe(400);
    const ok = await cfg("h1", { version: 1, sections: [{ type: "events" }, { type: "leaderboard", title: "Standings" }] });
    expect(ok.status).toBe(200);
    expect((await publish("h1", ok.json.pullNumber)).status).toBe(200);
    expect(w.fake.readJson("main", "content/verticals/ai-ml/sections.json").sections).toHaveLength(2);
  });

  it("publishing waits for green CI on the exact version", async () => {
    const r = await save("h1");
    w.fake.ciStatus.set(r.json.headSha, "in_progress");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(409);
    w.fake.ciStatus.set(r.json.headSha, "failure");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(409);
    w.fake.ciStatus.set(r.json.headSha, "success");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
  });

  it("a skipped site check is not enough to publish a section (EGM finding)", async () => {
    const r = await save("h1");
    w.fake.ciStatus.set(r.json.headSha, "skipped");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(409);
  });

  it("odd input is refused with a 400, never written (EGM findings)", async () => {
    const send = (change: Record<string, unknown>, images?: unknown) => w.call("h1", "POST", "/api/sections", { change: { target: target("events"), mode: "save", slug: "orientation", create: true, ...change }, images });
    expect((await send({ frontmatter: { ...event(), "x\nsecret": "y" } })).status).toBe(400);
    expect((await send({ frontmatter: event(), body: 42 })).status).toBe(400);
    expect((await send({ frontmatter: ["nope"] })).status).toBe(400);
    const two = [{ field: "poster", filename: "a.png", base64: PNG_B64 }, { field: "poster", filename: "b.png", base64: PNG_B64 }];
    expect((await send({ frontmatter: event() }, two)).status).toBe(400);
    expect((await w.call("h1", "POST", "/api/sections", { change: { target: { scope: "constructor", type: "events" }, mode: "save", slug: "x", frontmatter: event(), create: true } })).status).toBe(400);
    expect((await w.call("h1", "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "__proto__" }, mode: "json", data: {} } })).status).toBe(400);
    expect((await w.call("sa1", "POST", "/api/sections/editors", { vertical: "constructor", type: "events", login: "m1", action: "grant" })).status).toBe(400);
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("the second of two requests editing the same item is refused once the first is published", async () => {
    const first = await save("h1");
    await publish("h1", first.json.pullNumber);
    const a = await save("h1", { create: false, fm: event({ venue: "Hall A" }) });
    const b = await save("sa1", { create: false, fm: event({ venue: "Hall B" }) });
    expect((await publish("h1", a.json.pullNumber)).status).toBe(200);
    const stale = await publish("sa1", b.json.pullNumber);
    expect(stale.status).toBe(409);
    expect(matter(w.fake.readText("main", EVENT_PATH)!).data.venue).toBe("Hall A");
  });

  it("an item can be removed, and a stale version can't be published", async () => {
    const r = await save("h1");
    expect((await publish("h1", r.json.pullNumber, "0".repeat(40))).status).toBe(409);
    await publish("h1", r.json.pullNumber);
    const del = await w.call("h1", "POST", "/api/sections", { change: { target: target("events"), mode: "delete", slug: "orientation" } });
    expect(del.status).toBe(200);
    expect((await publish("h1", del.json.pullNumber)).status).toBe(200);
    expect(w.fake.readText("main", EVENT_PATH)).toBeNull();
    expect(lastMainMessage().split("\n")[0]).toMatch(/^chore\(ai-ml\): remove events orientation \(#\d+\)$/);
  });

  it("a poster upload goes into this vertical's upload folder on the request only", async () => {
    const r = await w.call("h1", "POST", "/api/sections", {
      change: { target: target("events"), mode: "save", slug: "orientation", frontmatter: event(), body: "", create: true },
      images: [{ field: "poster", filename: "poster.png", base64: PNG_B64 }],
    });
    expect(r.status).toBe(200);
    const poster = String(matter(w.fake.readText(r.json.branch, EVENT_PATH)!).data.poster);
    expect(poster).toMatch(/^\/uploads\/sections\/ai-ml\/orientation-[a-z0-9]+\.png$/);
    expect(w.fake.readFile("main", `apps/main-portal/public${poster}`)).toBeNull();
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readFile("main", `apps/main-portal/public${poster}`)).not.toBeNull();
  });
});

describe("sections: granted editors", () => {
  it("a Member can't edit until the Head grants access; then they publish directly as editor", async () => {
    expect((await save("m1")).status).toBe(403);
    const g = await grant("h1", "m1");
    expect(g.status).toBe(200);
    expect(w.rolesOnMain().section_editors).toEqual({ "ai-ml": { events: ["m1"] } });
    expect(lastMainMessage()).toMatch(/^chore\(governance\): grant @m1 events access in ai-ml by @h1/);
    const r = await save("m1");
    expect(r.status).toBe(200);
    expect((await publish("m1", r.json.pullNumber)).status).toBe(200);
    expect(lastMainMessage()).toContain("Published-by: @m1 <m1@users.noreply.github.com> (editor)");
  });

  it("only the Head or a Superadmin grants, and only to that vertical's Members and Deputies", async () => {
    expect((await grant("d1", "m1")).status).toBe(403);
    expect((await grant("m1", "m2")).status).toBe(403);
    expect((await grant("h2", "m1")).status).toBe(403);
    expect((await grant("h1", "x1")).status).toBe(400);
    expect((await grant("h1", "h2")).status).toBe(400);
    expect((await grant("h1", "m1", "nonsense")).status).toBe(400);
    expect((await grant("sa1", "d1", "leaderboard")).status).toBe(200);
  });

  it("access is per section type and per vertical", async () => {
    await grant("h1", "m1");
    expect((await save("m1", { type: "projects", slug: "bot", fm: { title: "Bot", tagline: "t", summary: "s" } })).status).toBe(403);
    expect((await save("m1", { scope: "full-stack" })).status).toBe(403);
    const cfg = await w.call("m1", "POST", "/api/sections", { change: { target: { scope: "ai-ml", type: "sections" }, mode: "config", data: { version: 1, sections: [] } } });
    expect(cfg.status).toBe(403);
  });

  it("revoking access (or losing the role) stops an open request from being published", async () => {
    await grant("h1", "m1");
    const r = await save("m1");
    await grant("h1", "m1", "events", "revoke");
    expect((await publish("m1", r.json.pullNumber)).status).toBe(403);
    // the Head can still publish it, but the author changed it, so the author must be allowed too
    expect((await publish("h1", r.json.pullNumber)).status).toBe(403);
  });

  it("extra files pushed onto the request branch block publishing", async () => {
    await grant("h1", "m1");
    const r = await save("m1");
    w.fake.push(r.json.branch, { "content/club/roles.json": "{}" }, { author: "m1" });
    const p = await publish("m1", r.json.pullNumber);
    expect(p.status).toBe(400);
    expect(w.fake.readJson("main", "content/club/roles.json").superadmins).toEqual(["sa1", "sa2"]);
  });

  it("someone without access who changed the request blocks publishing, even for the Head", async () => {
    await grant("h1", "m1");
    const r = await save("m1");
    w.fake.push(r.json.branch, { [EVENT_PATH]: "---\ntitle: \"Hacked\"\n---\n" }, { author: "d2" });
    expect((await publish("m1", r.json.pullNumber)).status).toBe(403);
    expect((await publish("h1", r.json.pullNumber)).status).toBe(403);
    expect(w.fake.readText("main", EVENT_PATH)).toBeNull();
  });

  it("anything pushed after the Studio's commit blocks publishing, even by the Head and even with a forged author", async () => {
    const r = await save("h1");
    w.fake.push(r.json.branch, { [EVENT_PATH]: "---\ntitle: \"Only a title\"\n---\n" }, { author: "h1" });
    const p = await publish("h1", r.json.pullNumber);
    expect(p.status).toBe(403);
    expect(p.json.error).toMatch(/changed outside the Studio/);
    // EGM finding: commit authors come from an email anyone can set, so they are never trusted.
    await grant("h1", "m1");
    const q = await save("m1", { slug: "second" });
    w.fake.push(q.json.branch, { "content/verticals/ai-ml/events/second.md": "---\ntitle: \"x\"\n---\n" }, { author: "m1" });
    expect((await publish("h1", q.json.pullNumber)).status).toBe(403);
    expect(w.fake.readText("main", "content/verticals/ai-ml/events/second.md")).toBeNull();
  });

  it("a seal copied into another request's description doesn't make it publishable", async () => {
    const a = await save("h1");
    const b = await save("h1", { slug: "other" });
    const pullB = w.fake.pull(b.json.pullNumber) as unknown as { body: string };
    pullB.body = (w.fake.pull(a.json.pullNumber) as unknown as { body: string }).body;
    expect((await publish("h1", b.json.pullNumber)).status).toBe(403);
    (w.fake.pull(a.json.pullNumber) as unknown as { body: string }).body = "no seal";
    expect((await publish("h1", a.json.pullNumber)).status).toBe(403);
  });

  it("the author or a section editor can withdraw; others can't", async () => {
    await grant("h1", "m1");
    const r = await save("m1");
    expect((await w.call("m2", "POST", "/api/sections/withdraw", { pullNumber: r.json.pullNumber })).status).toBe(403);
    expect((await w.call("m1", "POST", "/api/sections/withdraw", { pullNumber: r.json.pullNumber })).status).toBe(200);
    expect(w.fake.pull(r.json.pullNumber).state).toBe("closed");
  });
});

describe("sections: leaderboard, people and club sections", () => {
  it("a leaderboard is saved as one validated JSON file", async () => {
    const board = { version: 1, boards: [{ id: "dec", title: "December", period: "Dec 2026", unit: "points", status: "active", entries: [{ id: "asha", name: "Asha", score: 30 }] }] };
    const bad = await w.call("h1", "POST", "/api/sections", { change: { target: target("leaderboard"), mode: "json", data: { ...board, boards: [{ ...board.boards[0], entries: [{ id: "a", name: "A", score: "lots" }] }] } } });
    expect(bad.status).toBe(400);
    const r = await w.call("h1", "POST", "/api/sections", { change: { target: target("leaderboard"), mode: "json", data: board } });
    expect(r.status).toBe(200);
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readJson("main", "content/verticals/ai-ml/leaderboard.json")).toEqual(board);
  });

  it("people: a Head edits their own vertical's team, a PR Head every team, Superadmins appoint PR Heads", async () => {
    const person = { name: "Asha", role: "Deputy", github: "asha" };
    expect((await save("h1", { scope: "club", type: "people", team: "ai-ml", slug: "asha", fm: person })).status).toBe(200);
    expect((await save("h1", { scope: "club", type: "people", team: "full-stack", slug: "asha", fm: person })).status).toBe(403);
    expect((await save("m1", { scope: "club", type: "people", team: "pr", slug: "asha", fm: person })).status).toBe(403);
    expect((await w.call("h1", "POST", "/api/sections/editors", { prHead: "m1", action: "grant" })).status).toBe(403);
    expect((await w.call("sa1", "POST", "/api/sections/editors", { prHead: "m1", action: "grant" })).status).toBe(200);
    const r = await save("m1", { scope: "club", type: "people", team: "pr", slug: "asha", fm: person });
    expect(r.status).toBe(200);
    expect((await publish("m1", r.json.pullNumber)).status).toBe(200);
    expect(lastMainMessage()).toContain("(pr_head)");
    expect(w.fake.readText("main", "content/club/people/pr/asha.md")).toContain('"Asha"');
  });

  // Owner decision 2026-12-01: a vertical's Head (or a Superadmin) can give its Deputies and Members access to
  // their own team's People entries; the grant never reaches other teams.
  it("people_access_granted_by_the_head_lets_a_deputy_edit_only_their_own_teams_people", async () => {
    const person = { name: "Asha", role: "Deputy", github: "asha" };
    expect((await save("d1", { scope: "club", type: "people", team: "ai-ml", slug: "asha", fm: person })).status).toBe(403);
    // only the Head or a Superadmin can grant it, and only to that vertical's Members or Deputies
    expect((await w.call("d2", "POST", "/api/sections/editors", { vertical: "ai-ml", type: "people", login: "d1", action: "grant" })).status).toBe(403);
    expect((await w.call("h1", "POST", "/api/sections/editors", { vertical: "ai-ml", type: "people", login: "x1", action: "grant" })).status).toBe(400);
    expect((await w.call("h1", "POST", "/api/sections/editors", { vertical: "ai-ml", type: "people", login: "d1", action: "grant" })).status).toBe(200);
    expect(w.fake.readJson("main", "content/club/roles.json").section_editors["ai-ml"].people).toEqual(["d1"]);
    const r = await save("d1", { scope: "club", type: "people", team: "ai-ml", slug: "asha", fm: person });
    expect(r.status).toBe(200);
    expect((await save("d1", { scope: "club", type: "people", team: "full-stack", slug: "asha", fm: person })).status).toBe(403);
    expect((await save("d1", { scope: "club", type: "people", team: "pr", slug: "asha", fm: person })).status).toBe(403);
    expect((await publish("d1", r.json.pullNumber)).status).toBe(200);
    expect(lastMainMessage()).toContain("Published-by: @d1 <d1@users.noreply.github.com> (editor)");
    // the Sections screen offers the People list to them
    const overview = await w.call("d1", "GET", "/api/sections");
    expect(overview.json.peopleTeams).toEqual(["ai-ml"]);
  });

  // Bug (PR #66, 2026-12-01): a request merged on GitHub stayed in the Studio list; Withdraw only said
  // "already closed" and the card never went away. Both actions now answer with code "closed" so the list drops it.
  it("a_request_already_merged_or_closed_on_github_reports_closed_to_publish_and_withdraw", async () => {
    const merged = await save("h1");
    Object.assign(w.fake.pull(merged.json.pullNumber), { state: "closed", merged: true });
    const p = await publish("h1", merged.json.pullNumber);
    expect(p.status).toBe(409);
    expect(p.json.code).toBe("closed");
    expect(p.json.error).toMatch(/already published/);
    const wd = await w.call("h1", "POST", "/api/sections/withdraw", { pullNumber: merged.json.pullNumber });
    expect(wd.status).toBe(409);
    expect(wd.json.code).toBe("closed");

    const closed = await save("h1", { slug: "other-event" });
    Object.assign(w.fake.pull(closed.json.pullNumber), { state: "closed", merged: false });
    const wd2 = await w.call("h1", "POST", "/api/sections/withdraw", { pullNumber: closed.json.pullNumber });
    expect(wd2.json.code).toBe("closed");
    expect(wd2.json.error).toMatch(/already closed/);
  });

  it("club events are closed to Heads and outsiders; a Superadmin publishes them", async () => {
    // Owner decision 2026-12-01: no longer Superadmin-only. Office Bearers and grantees are covered in clubSections.test.ts.
    expect((await save("h1", { scope: "club" })).status).toBe(403);
    const r = await save("sa1", { scope: "club" });
    expect(r.status).toBe(200);
    expect(r.json.branch).toMatch(/^section\/club\//);
    expect((await publish("sa1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readText("main", "content/club/events/orientation.md")).not.toBeNull();
  });

  it("the overview lists what each user can edit and their open requests", async () => {
    await grant("h1", "m1");
    const r = await save("m1");
    const m1 = await w.call("m1", "GET", "/api/sections");
    expect(m1.json.targets).toEqual([{ scope: "ai-ml", types: ["events"], manage: false }]);
    expect(m1.json.requests.map((q: { pullNumber: number }) => q.pullNumber)).toEqual([r.json.pullNumber]);
    const h1 = await w.call("h1", "GET", "/api/sections");
    expect(h1.json.managed.map((m: { vertical: string }) => m.vertical)).toEqual(["ai-ml"]);
    expect(h1.json.requests).toHaveLength(1);
    const x1 = await w.call("x1", "GET", "/api/sections");
    expect(x1.json.targets).toEqual([]);
    expect(x1.json.requests).toEqual([]);
  });
});

// Owner request (2026-11-29): access is edited on screen and stored with one "Save access" button (no popup),
// as a single roles.json commit per vertical.
describe("sections: save all access for a vertical at once", () => {
  const setAccess = (login: string, editors: Record<string, string[]>, vertical = "ai-ml") =>
    w.call(login, "POST", "/api/sections/editors", { vertical, action: "set", editors });

  it("the Head saves several grants in one commit, and an unchanged save writes nothing", async () => {
    const before = w.mainTip();
    const r = await setAccess("h1", { events: ["m1", "d1"], "hall-of-fame": ["m2"] });
    expect(r.status).toBe(200);
    expect(w.rolesOnMain().section_editors).toEqual({ "ai-ml": { events: ["m1", "d1"], "hall-of-fame": ["m2"] } });
    expect(w.fake.history("main").filter((c) => !c.parents.includes(before) || c.sha !== before).length).toBeGreaterThan(0);
    expect(lastMainMessage()).toMatch(/^chore\(governance\): update section access in ai-ml by @h1/);
    const tip = w.mainTip();
    const again = await setAccess("h1", { events: ["m1", "d1"], "hall-of-fame": ["m2"] });
    expect(again.status).toBe(200);
    expect(again.json.message).toBe("No change.");
    expect(w.mainTip()).toBe(tip);
  });

  it("removing people works, and every listed person must be a Member or Deputy of that vertical", async () => {
    await setAccess("h1", { events: ["m1"] });
    expect((await setAccess("h1", { events: [] })).status).toBe(200);
    expect(w.rolesOnMain().section_editors).toEqual({});
    expect((await setAccess("h1", { events: ["x1"] })).status).toBe(400);
    expect((await setAccess("h1", { nonsense: ["m1"] })).status).toBe(400);
  });

  it("a_grant_for_someone_who_left_the_vertical_does_not_block_saving_access", async () => {
    // m1 holds an old grant but is no longer a Member of ai-ml (e.g. roles changed outside the Studio).
    const roles = w.rolesOnMain();
    roles.section_editors = { "ai-ml": { events: ["m1"] } };
    roles.members["ai-ml"] = roles.members["ai-ml"].filter((u: string) => u !== "m1");
    w.fake.push("main", { "content/club/roles.json": JSON.stringify(roles, null, 2) });
    setCachedRoles(roles);
    const r = await setAccess("h1", { events: ["m1", "d1"] });
    expect(r.status).toBe(200);
    expect(w.rolesOnMain().section_editors).toEqual({ "ai-ml": { events: ["d1"] } });
  });

  it("a_new_grant_to_someone_outside_the_vertical_is_refused_by_name", async () => {
    const r = await setAccess("h1", { events: ["x1"] });
    expect(r.status).toBe(400);
    expect(r.json.error).toContain("@x1");
  });

  it("only the vertical's Head or a Superadmin can save access", async () => {
    expect((await setAccess("d1", { events: ["m1"] })).status).toBe(403);
    expect((await setAccess("h2", { events: ["m1"] })).status).toBe(403);
    expect((await setAccess("sa1", { events: ["m1"] })).status).toBe(200);
  });
});


describe("new portal collections use the existing reviewed section pipeline",()=>{
  const cases=[
    {type:"hackathon-calendar",fm:{title:"External hack",date:"2026-12-02",organiser:"Host",url:"https://example.org/hack"}},
    {type:"senior-tapes",fm:{title:"Interview",url:"https://example.org/interview",description:"Lessons",source:"Club"}},
    {type:"find-people",fm:{title:"Team",url:"https://example.org/team",description:"Meet people",buttonLabel:"Find teammates"}},
  ];
  for(const {type,fm} of cases) it(`${type}: section-specific grant, validated save and publish`,async()=>{
    expect((await save("m1",{type,fm,body:""})).status).toBe(403);
    expect((await grant("h1","m1",type)).status).toBe(200);
    expect((await save("m1",{type,fm:{...fm,url:"javascript:alert(1)"},body:""})).status).toBe(400);
    const request=await save("m1",{type,fm,body:""});
    expect(request.status).toBe(200);
    expect((await publish("m1",request.json.pullNumber)).status).toBe(200);
    expect(matter(w.fake.readText("main",`content/verticals/ai-ml/${type}/orientation.md`)!).data).toMatchObject(fm);
    expect((await save("m1",{scope:"full-stack",type,fm,body:""})).status).toBe(403);
  });
  it("publishes a configuration with Blogs between the new sections",async()=>{
    const config={version:1,sections:[{type:"events"},{type:"hackathon-calendar"},{type:"find-people"},{type:"hall-of-fame"},{type:"blogs"},{type:"senior-tapes"}]};
    const request=await w.call("h1","POST","/api/sections",{change:{target:target("sections"),mode:"config",data:config}});
    expect(request.status).toBe(200);
    expect((await publish("h1",request.json.pullNumber)).status).toBe(200);
    expect(w.fake.readJson("main","content/verticals/ai-ml/sections.json")).toEqual(config);
  });
});



describe("compatible Hall of Fame and whole-collection featured limit",()=>{
  const entry=(count=1,over:Record<string,unknown>={})=>({people:Array.from({length:count},(_,i)=>({name:`Person ${i+1}`})),featured:true,result:"Winner",event:"Hack",year:"2026",summary:"Built a winning project",...over});
  const file=(slug:string)=>`content/verticals/ai-ml/hall-of-fame/${slug}.md`;
  const seed=(slug:string,fm:Record<string,unknown>)=>w.fake.push("main",{[file(slug)]:matter.stringify("Story",fm)});
  const add=(slug:string,fm:Record<string,unknown>)=>save("h1",{type:"hall-of-fame",slug,fm});
  it("accepts legacy teams without new fields and optional team for individuals",async()=>{
    const {featured,...legacy}=entry(2,{team:"Team Byte"});
    expect((await add("legacy",legacy)).status).toBe(200);
    expect((await add("individual",entry())).status).toBe(200);
    expect((await save("m1",{type:"hall-of-fame",fm:entry()})).status).toBe(403);
  });
  it("counts every person, including teams and changes in one batch, before writing",async()=>{
    seed("two",entry(2));
    const before=w.fake.branches("section/");
    const bad=await add("two-more",entry(2));
    expect(bad.status).toBe(400);
    expect(bad.json.error).toMatch(/at most 3 people.*4/);
    expect(w.fake.branches("section/")).toEqual(before);
    const batch=await w.call("h1","POST","/api/sections",{changes:["one","another"].map(slug=>({target:target("hall-of-fame"),mode:"save",slug,create:true,frontmatter:entry(),body:""}))});
    expect(batch.status).toBe(400);
    expect(batch.json.error).toMatch(/at most 3 people/);
    expect((await add("archive",entry(8,{featured:false}))).status).toBe(200);
  });
  it("rechecks latest main: two valid requests cannot publish a fourth person",async()=>{
    seed("existing",entry(2));
    const a=await add("first",entry()),b=await add("second",entry());
    expect(a.status).toBe(200);expect(b.status).toBe(200);
    expect((await publish("h1",a.json.pullNumber)).status).toBe(200);
    const tip=w.mainTip();
    const blocked=await publish("h1",b.json.pullNumber);
    expect(blocked.status).toBe(409);expect(blocked.json.error).toMatch(/at most 3 people.*4/);
    expect(w.mainTip()).toBe(tip);expect(w.fake.readText("main",file("second"))).toBeNull();
    expect((await add("third",entry())).status).toBe(400);
  });
  it("serializes simultaneous publishes and releases the lock on failure",async()=>{
    seed("existing",entry(2));
    const a=await add("first",entry()),b=await add("second",entry());
    const results=await Promise.all([publish("h1",a.json.pullNumber),publish("h1",b.json.pullNumber)]);
    expect(results.map(r=>r.status).sort()).toEqual([200,409]);
    const loser=results[0].status===409?a:b;
    const again=await publish("h1",loser.json.pullNumber);
    expect(again.status).toBe(409);expect(again.json.error).toMatch(/at most 3 people/);
    // A valid archive save/publish after the rejected request proves cleanup did not leave the lock stuck.
    const archive=await add("archive",entry(1,{featured:false}));
    expect((await publish("h1",archive.json.pullNumber)).status).toBe(200);
  });
  it("can unfeature or delete and replace people atomically in one request",async()=>{
    seed("old",entry(3));
    const request=await w.call("h1","POST","/api/sections",{changes:[{target:target("hall-of-fame"),mode:"delete",slug:"old"},{target:target("hall-of-fame"),mode:"save",slug:"new",create:true,frontmatter:entry(3),body:""}]});
    expect(request.status).toBe(200);
    expect((await publish("h1",request.json.pullNumber)).status).toBe(200);
    expect(w.fake.readText("main",file("old"))).toBeNull();
  });
  it("isolates nested portrait uploads and publishes only referenced people images",async()=>{
    const request=await w.call("h1","POST","/api/sections",{change:{target:target("hall-of-fame"),mode:"save",slug:"asha",create:true,frontmatter:entry(2),body:"Story"},images:[0,1].map(i=>({field:`people.${i}.photo`,filename:`portrait-${i}.png`,base64:PNG_B64}))});
    expect(request.status).toBe(200);
    const portraits=matter(w.fake.readText(request.json.branch,file("asha"))!).data.people.map((p:{photo:string})=>p.photo);
    for(const photo of portraits) expect(w.fake.readFile("main",`apps/main-portal/public${photo}`)).toBeNull();
    expect((await publish("h1",request.json.pullNumber)).status).toBe(200);
    for(const photo of portraits) expect(w.fake.readFile("main",`apps/main-portal/public${photo}`)).not.toBeNull();
    expect((await w.call("h1","POST","/api/sections",{change:{target:target("hall-of-fame"),mode:"save",slug:"bad-index",create:true,frontmatter:entry(),body:""},images:[{field:"people.7.photo",filename:"p.png",base64:PNG_B64}]})).status).toBe(400);
  });
});


describe("dedicated Q&A section publishing",()=>{
 const board={version:1,introduction:"Ask the community.",guidance:"Add some context."};
 const submit=(login:string,data:unknown,scope="ai-ml")=>w.call(login,"POST","/api/sections",{change:{target:target("q-and-a",scope),mode:"json",data}});
 it("validates the board and uses section-specific permissions and reviewed publishing",async()=>{
  expect((await submit("m1",board)).status).toBe(403);
  expect((await grant("h1","m1","q-and-a")).status).toBe(200);
  expect((await submit("m1",{...board,introduction:""})).status).toBe(400);
  expect((await submit("m1",{...board,thread:"post:ai-ml/other"})).status).toBe(400);
  const request=await submit("m1",board);expect(request.status).toBe(200);
  expect((await publish("m1",request.json.pullNumber)).status).toBe(200);
  expect(w.fake.readJson("main","content/verticals/ai-ml/q-and-a.json")).toEqual(board);
  expect((await submit("m1",board,"full-stack")).status).toBe(403);
  // Owner decision 2026-12-01: the Club can use every section type, Q&A included (was refused before).
  expect((await submit("sa1",board,"club")).status).toBe(200);
 });
});

describe("OSS single Contributor of the Month",()=>{
 const entry={people:[{name:"Contributor"}],featured:true,result:"Contributor of the Month",event:"Open source",year:"2026",summary:"Meaningful contributions"};
 const add=(slug:string,fm:Record<string,unknown>=entry)=>save("sa1",{scope:"open-source",type:"hall-of-fame",slug,fm});
 it("rejects a multi-person feature when saving",async()=>{
  const response=await add("team",{...entry,people:[{name:"One"},{name:"Two"}]});
  expect(response.status).toBe(400);expect(response.json.error).toMatch(/at most 1 person.*2/);
 });
 it("rechecks the whole OSS collection when separately valid requests publish",async()=>{
  const a=await add("first"),b=await add("second");
  expect(a.status).toBe(200);expect(b.status).toBe(200);
  expect((await publish("sa1",a.json.pullNumber)).status).toBe(200);
  const blocked=await publish("sa1",b.json.pullNumber);
  expect(blocked.status).toBe(409);expect(blocked.json.error).toMatch(/at most 1 person.*2/);
  expect((await add("third")).status).toBe(400);
  expect((await add("archive",{...entry,featured:false})).status).toBe(200);
 });
});

it('CMS saves and publishes separate registration dates for an SSN Hacks calendar listing',async()=>{
 const fm={title:'Winter hack',date:'2026-12-28',endDate:'2026-12-29',registrationStartDate:'2026-12-01',registrationDeadline:'2026-12-04',duration:24,durationUnit:'hours',organiser:'Host',url:'https://example.org/hack'};
 const request=await save('sa1',{scope:'ssnhacks',type:'hackathon-calendar',slug:'winter',fm,body:''});
 expect(request.status).toBe(200);
 expect((await publish('sa1',request.json.pullNumber)).status).toBe(200);
 expect(matter(w.fake.readText('main','content/verticals/ssnhacks/hackathon-calendar/winter.md')!).data).toMatchObject(fm);
});
