import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, ROLES_PATH, type World } from "./harness";
import { setCachedRoles } from "@/lib/roles";

// Club sections (owner decision 2026-12-01): Superadmins, Office Bearers (automatically) and anyone a Superadmin
// grants one club section may edit them; Office Bearers also switch club sections on/off; only Superadmins appoint
// Office Bearers or grant. People keeps its own rules. Roles come from main (ob1 and g1 are not in any vertical).
let w: World;
const CONFIG = "content/club/sections.json";
const board = { version: 1, introduction: "Ask the community.", guidance: "Add some context." };
const event = { title: "Orientation", date: "2026-12-02", time: "17:30", venue: "Main hall", kind: "community", summary: "Meet the club." };
const person = { name: "Asha", title: "Lead", photo: "", order: 1 };
const target = (type: string, scope = "club", team?: string) => ({ scope, type, ...(team ? { team } : {}) });
const saveEvent = (login: string) =>
  w.call(login, "POST", "/api/sections", { change: { target: target("events"), mode: "save", slug: "orientation", frontmatter: event, body: "Bring a laptop.", create: true } });
const saveQa = (login: string) => w.call(login, "POST", "/api/sections", { change: { target: target("q-and-a"), mode: "json", data: board } });
const savePerson = (login: string) =>
  w.call(login, "POST", "/api/sections", { change: { target: target("people", "club", "pr"), mode: "save", slug: "asha", frontmatter: person, body: "", create: true } });
const saveConfig = (login: string, sections: unknown[]) =>
  w.call(login, "POST", "/api/sections", { change: { target: { scope: "club", type: "sections" }, mode: "config", data: { version: 1, sections } } });
const publish = (login: string, pull: number) => w.call(login, "POST", "/api/sections/publish", { pullNumber: pull, expectedHeadSha: w.fake.headSha(pull) });
const editors = (login: string | null, body: Record<string, unknown>) => w.call(login, "POST", "/api/sections/editors", body);
const lastMainMessage = () => w.fake.history("main")[0].message;

function setRoles(extra: Record<string, unknown>) {
  const roles = { ...w.rolesOnMain(), ...extra };
  w.fake.push("main", { [ROLES_PATH]: JSON.stringify(roles, null, 2) });
  setCachedRoles(roles);
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
  for (const u of ["ob1", "g1", "ob2", "g2"]) w.fake.addUser(u, u.toUpperCase(), { collaborator: true });
  setRoles({ office_bearers: ["ob1"], club_section_editors: { "q-and-a": ["g1"] } });
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("club sections", () => {
  it("an_office_bearer_can_edit_and_switch_club_sections_but_not_grant_access", async () => {
    const r = await saveEvent("ob1");
    expect(r.status).toBe(200);
    expect((await publish("ob1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readText("main", "content/club/events/orientation.md")).not.toBeNull();
    expect(lastMainMessage()).toContain("Published-by: @ob1 <ob1@users.noreply.github.com> (office_bearer)");

    const cfg = await saveConfig("ob1", [{ type: "events" }, { type: "q-and-a" }]);
    expect(cfg.status).toBe(200);
    expect(cfg.json.request.check).toMatchObject({ ok: true, kind: "config", scope: "club" });
    expect((await publish("ob1", cfg.json.pullNumber)).status).toBe(200);
    expect(w.fake.readJson("main", CONFIG).sections).toEqual([{ type: "events" }, { type: "q-and-a" }]);

    expect((await editors("ob1", { action: "set", clubGrants: { events: ["x1"] } })).status).toBe(403);
    expect((await editors("ob1", { action: "set", officeBearers: ["x1"] })).status).toBe(403);
    expect(w.rolesOnMain().office_bearers).toEqual(["ob1"]);
  });

  it("the_club_config_is_checked_with_club_rules", async () => {
    expect((await saveConfig("ob1", [{ type: "blogs" }])).status).toBe(400);
    expect((await saveConfig("ob1", [{ type: "leaderboard" }])).status).toBe(200);
    expect((await saveConfig("x1", [{ type: "events" }])).status).toBe(403);
    expect((await saveConfig("h1", [{ type: "events" }])).status).toBe(403);
  });

  it("office_bearers_get_no_people_page_access", async () => {
    expect((await savePerson("ob1")).status).toBe(403);
    const overview = await w.call("ob1", "GET", "/api/sections");
    const club = overview.json.targets.find((t: any) => t.scope === "club");
    expect(club.types).toContain("events");
    expect(club.types).not.toContain("people");
    expect(club.manage).toBe(true);
    expect(overview.json.peopleTeams).toEqual([]);
  });

  it("a_club_grantee_edits_only_the_granted_club_section", async () => {
    expect((await saveEvent("g1")).status).toBe(403);
    expect((await saveConfig("g1", [{ type: "events" }])).status).toBe(403);
    expect((await savePerson("g1")).status).toBe(403);
    const r = await saveQa("g1");
    expect(r.status).toBe(200);
    expect((await publish("g1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readJson("main", "content/club/q-and-a.json")).toEqual(board);
    expect(lastMainMessage()).toContain("(editor)");
    const overview = await w.call("g1", "GET", "/api/sections");
    expect(overview.json.targets).toEqual([{ scope: "club", types: ["q-and-a"], manage: false }]);
    expect(overview.json.clubGrants).toBeUndefined();
  });

  it("a_superadmin_saves_office_bearers_from_team_and_roles", async () => {
    const r = await editors("sa1", { action: "set", officeBearers: ["ob1", "OB1", "ob2"] });
    expect(r.status).toBe(200);
    expect(w.rolesOnMain().office_bearers).toEqual(["ob1", "ob2"]);
    expect(r.json.officeBearers).toEqual(["ob1", "ob2"]);
    expect(w.fake.history("main")[0].message).toContain("by @sa1");
    // an Office Bearer appointed this way can edit straight away
    expect((await saveEvent("ob2")).status).toBe(200);
    // same list again writes nothing
    const tip = w.mainTip();
    expect((await editors("sa1", { action: "set", officeBearers: ["ob2", "ob1"] })).json.message).toBe("No change.");
    expect(w.mainTip()).toBe(tip);
    expect((await editors("sa1", { action: "set", officeBearers: [] })).status).toBe(200);
    expect(w.rolesOnMain().office_bearers ?? []).toEqual([]);
  });

  it("only_superadmins_appoint_office_bearers_and_grant_club_sections", async () => {
    for (const login of ["h1", "d1", "m1", "x1", "g1"]) {
      expect((await editors(login, { action: "set", officeBearers: ["x1"] })).status).toBe(403);
      expect((await editors(login, { action: "set", clubGrants: { events: ["x1"] } })).status).toBe(403);
    }
    expect((await editors(null, { action: "set", officeBearers: ["x1"] })).status).toBe(401);
  });

  it("club_grants_are_saved_whole_checked_and_need_no_vertical_membership", async () => {
    const r = await editors("sa1", { action: "set", clubGrants: { events: ["g2"], roadmap: [], "q-and-a": ["g1"] } });
    expect(r.status).toBe(200);
    expect(w.rolesOnMain().club_section_editors).toEqual({ events: ["g2"], "q-and-a": ["g1"] });
    expect(r.json.clubGrants).toEqual({ events: ["g2"], "q-and-a": ["g1"] });
    expect((await saveEvent("g2")).status).toBe(200);
    expect((await editors("sa1", { action: "set", clubGrants: { people: ["x1"] } })).status).toBe(400);
    expect((await editors("sa1", { action: "set", clubGrants: { nope: ["x1"] } })).status).toBe(400);
    expect((await editors("sa1", { action: "set", clubGrants: { events: ["bad name"] } })).status).toBe(400);
    expect((await editors("sa1", { action: "set", clubGrants: { events: Array.from({ length: 51 }, (_, i) => `u${i}`) } })).status).toBe(400);
    expect((await editors("sa1", { action: "set", officeBearers: ["bad name"] })).status).toBe(400);
    expect((await editors("sa1", { action: "set", officeBearers: Array.from({ length: 51 }, (_, i) => `u${i}`) })).status).toBe(400);
    expect(w.rolesOnMain().club_section_editors).toEqual({ events: ["g2"], "q-and-a": ["g1"] });
  });

  it("office_bearers_and_club_grants_survive_every_roles_write", async () => {
    expect((await editors("sa1", { action: "set", clubGrants: { events: ["x1"], "q-and-a": ["g1"] } })).status).toBe(200);
    // an unrelated Team & roles write, and a PR Heads write
    expect((await w.roles("sa1", { action: "assign", targetUsername: "x2", role: "member", vertical: "ai-ml" })).status).toBe(200);
    expect((await editors("sa1", { action: "set", prHeads: ["x2"] })).status).toBe(200);
    expect((await editors("h1", { vertical: "ai-ml", type: "events", login: "m1", action: "grant" })).status).toBe(200);
    expect(w.rolesOnMain().office_bearers).toEqual(["ob1"]);
    expect(w.rolesOnMain().club_section_editors).toEqual({ events: ["x1"], "q-and-a": ["g1"] });
  });

  it("the_overview_shows_office_bearers_and_club_grants_to_superadmins_only", async () => {
    const sa = await w.call("sa1", "GET", "/api/sections");
    expect(sa.json.officeBearers).toEqual(["ob1"]);
    expect(sa.json.clubGrants).toEqual({ "q-and-a": ["g1"] });
    expect(sa.json.targets.find((t: any) => t.scope === "club").manage).toBe(true);
    const ob = await w.call("ob1", "GET", "/api/sections");
    expect(ob.json.officeBearers).toBeUndefined();
    expect(ob.json.clubGrants).toBeUndefined();
  });

  it("an_office_bearers_open_club_request_is_visible_to_other_office_bearers", async () => {
    setRoles({ office_bearers: ["ob1", "ob2"] });
    const r = await saveEvent("ob1");
    const list = await w.call("ob2", "GET", "/api/sections");
    expect(list.json.requests.map((q: any) => q.pullNumber)).toContain(r.json.pullNumber);
  });

  // Bug 2026-12-14: a new Office Bearer saw "Request access to Studio" because club roles never sent the GitHub invite.
  it("a_new_office_bearer_pr_head_or_club_grantee_gets_the_repo_invite", async () => {
    for (const u of ["newob", "newpr", "newgrant"]) w.fake.addUser(u, u.toUpperCase());
    const ob = await editors("sa1", { action: "set", officeBearers: ["ob1", "newob"] });
    expect(ob.status).toBe(200);
    expect(ob.json.invited).toEqual(["newob"]); // ob1 already had the role and access: no new invite
    expect((await editors("sa1", { action: "set", prHeads: ["newpr"] })).json.invited).toEqual(["newpr"]);
    expect((await editors("sa1", { action: "set", clubGrants: { "q-and-a": ["g1", "newgrant"] } })).json.invited).toEqual(["newgrant"]);
    for (const u of ["newob", "newpr", "newgrant"]) {
      expect(w.fake.invitations.has(u)).toBe(true);
      expect(w.fake.collaboratorPermission.get(u)).toBe("push");
    }
    expect(w.fake.collaboratorPermission.has("ob1")).toBe(false);
    expect(w.fake.collaboratorPermission.has("g1")).toBe(false);
  });
});
