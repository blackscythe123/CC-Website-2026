import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeWorld, CODEOWNERS_PATH, type World } from "./harness";
import * as bulkRoute from "@/app/api/roles/bulk/route";
import { applyBulkRoles } from "@/lib/roles";
import * as rolesRoute from "@/app/api/roles/route";
import * as requestsRoute from "@/app/api/roles/requests/route";

// Bulk role import, bulk application review and "move to another vertical" (2026-11-29, owner rule: bulk work
// writes ONE roles commit, because every roles commit redeploys the main site).
// Seed (harness): superadmins sa1, sa2; ai-ml Head h1, Deputies d1 d2, Members m1 m2 d3; full-stack Head h2, Deputy d3.
let w: World;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
  for (const u of ["ram-s", "asha", "ben", "chi", "dev", "new-head"]) w.fake.addUser(u, u.toUpperCase());
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function call(handler: (r: NextRequest) => Promise<Response>, login: string, method: string, body: unknown) {
  const req = new NextRequest("http://localhost:3001/api/x", {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${w.fake.tokenFor(login)}` },
    body: JSON.stringify(body),
  });
  const res = await handler(req);
  return { status: res.status, json: (await res.json()) as any };
}
const bulk = (login: string, rows: unknown[], extra: Record<string, unknown> = {}) => call(bulkRoute.POST as never, login, "POST", { rows, includePeople: false, ...extra });
const row = (login: string, vertical: string | null, role: string | null, extra: Record<string, unknown> = {}) => ({
  name: login.toUpperCase(),
  login,
  vertical,
  team: vertical,
  designation: role === "vertical_head" ? "Lead" : role === "deputy" ? "Sub Lead" : "Member",
  role,
  ...extra,
});
const commits = () => w.fake.history("main").length;
const collabPuts = () => w.fake.requests((r) => r.method === "PUT" && /\/collaborators\//.test(r.path)).map((c) => c.path.split("/").pop());

describe("bulk role import: one commit for many people", () => {
  it("n_rows_make_exactly_one_commit_with_one_short_line_and_codeowners_in_the_same_commit", async () => {
    const before = commits();
    const r = await bulk("sa1", [row("ram-s", "open-source", "vertical_head"), row("asha", "ai-ml", "member"), row("ben", "full-stack", "deputy"), row("chi", "ssnhacks", "member")]);
    expect(r.status).toBe(200);
    expect(r.json.appliedCount).toBe(4);
    expect(commits()).toBe(before + 1);
    const msg = w.fake.history("main")[0].message;
    expect(msg.includes("\n")).toBe(false);
    expect(msg.split(/\s+/).length).toBeLessThan(25);
    const roles = w.rolesOnMain();
    expect(roles.vertical_heads["open-source"]).toEqual(["ram-s"]);
    expect(roles.members["ai-ml"]).toContain("asha");
    expect(roles.deputies["full-stack"]).toContain("ben");
    expect(roles.members["ssnhacks"]).toEqual(["chi"]);
    expect(w.fake.readText("main", CODEOWNERS_PATH)).toContain("@ram-s");
  });

  it("a_repository_invite_goes_to_each_new_login_and_the_result_is_reported_per_row", async () => {
    w.fake.addUser("old-collab", "Old", { collaborator: true });
    const r = await bulk("sa1", [row("ram-s", "open-source", "member"), row("asha", "ai-ml", "member"), row("old-collab", "ai-ml", "member")]);
    expect(collabPuts().sort()).toEqual(["asha", "old-collab", "ram-s"]);
    const by = Object.fromEntries(r.json.results.map((x: any) => [x.login, x.invite]));
    expect(by).toEqual({ "ram-s": "invited", asha: "invited", "old-collab": "already_collaborator" });
  });

  it("a_failed_invite_is_reported_as_failed_not_as_invited", async () => {
    const real = globalThis.fetch;
    // the roles are still saved; only the invite for this login fails
    vi.stubGlobal("fetch", (url: any, init: any) => (/collaborators\/asha/.test(String(url)) && init?.method === "PUT" ? Promise.resolve(new Response("{}", { status: 500 })) : real(url, init)));
    const r = await bulk("sa1", [row("asha", "ai-ml", "member"), row("ben", "ai-ml", "member")]);
    const by = Object.fromEntries(r.json.results.map((x: any) => [x.login, x.invite]));
    expect(by.asha).toBe("failed");
    expect(by.ben).toBe("invited");
    expect(w.rolesOnMain().members["ai-ml"]).toContain("asha");
  });

  it("rows_that_change_nothing_are_skipped_and_no_commit_is_made_when_nothing_changes", async () => {
    const before = commits();
    const r = await bulk("sa1", [row("m1", "ai-ml", "member"), row("h1", "ai-ml", "vertical_head")]);
    expect(r.status).toBe(200);
    expect(r.json.committed).toBe(false);
    expect(r.json.noop).toBe(true);
    expect(r.json.results.map((x: any) => x.role)).toEqual(["noop", "noop"]);
    expect(commits()).toBe(before);
    expect(collabPuts()).toEqual([]);
  });

  it("an_unknown_github_user_is_skipped_and_the_others_still_go_in", async () => {
    const r = await bulk("sa1", [row("ghost-user", "ai-ml", "member"), row("asha", "ai-ml", "member")]);
    expect(r.json.results.find((x: any) => x.login === "ghost-user")).toMatchObject({ role: "skipped" });
    expect(w.rolesOnMain().members["ai-ml"]).toContain("asha");
    expect(w.rolesOnMain().members["ai-ml"]).not.toContain("ghost-user");
  });

  it("two_heads_for_one_vertical_in_the_same_paste_apply_neither", async () => {
    const before = commits();
    const r = await bulk("sa1", [row("asha", "open-source", "vertical_head"), row("ben", "open-source", "vertical_head")]);
    expect(r.json.results.map((x: any) => x.role)).toEqual(["skipped", "skipped"]);
    expect(commits()).toBe(before);
  });

  it("replacing_an_existing_head_needs_the_replace_confirmation", async () => {
    const refused = await bulk("sa1", [row("new-head", "ai-ml", "vertical_head")]);
    expect(refused.json.results[0].role).toBe("skipped");
    expect(w.rolesOnMain().vertical_heads["ai-ml"]).toEqual(["h1"]);
    const bare = await bulk("sa1", [row("new-head", "ai-ml", "vertical_head", { replaceHead: true })]);
    expect(bare.json.results[0].role).toBe("skipped"); // the old bare flag no longer confirms anything
    const ok = await bulk("sa1", [row("new-head", "ai-ml", "vertical_head", { replaces: { "ai-ml": "h1" } })]);
    expect(ok.json.results[0].role).toBe("applied");
    expect(w.rolesOnMain().vertical_heads["ai-ml"]).toEqual(["new-head"]);
  });

  it("a_replaced_head_becomes_a_deputy_of_that_vertical_and_is_not_dropped", async () => {
    await bulk("sa1", [row("new-head", "ai-ml", "vertical_head", { replaces: { "ai-ml": "H1" } })]);
    const roles = w.rolesOnMain();
    expect(roles.deputies["ai-ml"]).toContain("h1");
    expect(roles.vertical_heads["ai-ml"]).toEqual(["new-head"]);
  });

  it("a_replacement_is_refused_when_the_head_changed_since_the_preview", async () => {
    const before = commits();
    const r = await bulk("sa1", [row("new-head", "ai-ml", "vertical_head", { replaces: { "ai-ml": "someone-else" } })]);
    expect(r.json.results[0]).toMatchObject({ role: "skipped" });
    expect(r.json.results[0].message).toMatch(/Head changed since your preview/i);
    expect(commits()).toBe(before);
    expect(w.rolesOnMain().vertical_heads["ai-ml"]).toEqual(["h1"]);
    // a confirmation for a vertical that has no Head any more is stale too
    const none = await bulk("sa1", [row("new-head", "open-source", "vertical_head", { replaces: { "open-source": "h1" } })]);
    expect(none.json.results[0].role).toBe("skipped");
  });

  it("a_vertical_head_can_only_add_deputies_and_members_in_their_own_vertical", async () => {
    const r = await bulk("h1", [
      row("asha", "ai-ml", "member"),
      row("ben", "ai-ml", "deputy"),
      row("chi", "full-stack", "member"),
      row("dev", "ai-ml", "vertical_head"),
    ]);
    expect(r.status).toBe(200);
    const role = Object.fromEntries(r.json.results.map((x: any) => [x.login, x.role]));
    expect(role).toEqual({ asha: "applied", ben: "applied", chi: "skipped", dev: "skipped" });
    const roles = w.rolesOnMain();
    expect(roles.members["ai-ml"]).toContain("asha");
    expect(roles.deputies["ai-ml"]).toContain("ben");
    expect(roles.members["full-stack"] || []).not.toContain("chi");
    expect(roles.vertical_heads["ai-ml"]).toEqual(["h1"]);
    expect(collabPuts().sort()).toEqual(["asha", "ben"]);
  });

  it("a_head_whose_every_row_is_outside_their_vertical_gets_a_refusal_and_no_commit", async () => {
    const before = commits();
    const r = await bulk("h1", [row("chi", "full-stack", "member")]);
    expect(r.status).toBe(403);
    expect(commits()).toBe(before);
  });

  it("members_and_outsiders_cannot_bulk_add_anything", async () => {
    const before = commits();
    expect((await bulk("m1", [row("asha", "ai-ml", "member")])).status).toBe(403);
    expect((await bulk("x1", [row("asha", "ai-ml", "member")])).status).toBe(403);
    expect(commits()).toBe(before);
  });

  it("an_invalid_username_or_vertical_is_skipped_never_written", async () => {
    const r = await bulk("sa1", [row("../etc", "ai-ml", "member"), row("asha", "not-a-vertical", "member"), row("ben", "ai-ml", "member")]);
    expect(r.json.results.filter((x: any) => x.role === "skipped")).toHaveLength(2);
    expect(JSON.stringify(w.rolesOnMain())).not.toContain("etc");
    expect(w.rolesOnMain().members["ai-ml"]).toContain("ben");
  });
});

describe("bulk role import: People page entries go through ONE section request, never straight to main", () => {
  it("people_entries_for_all_rows_are_one_request_and_main_only_gets_the_roles_commit", async () => {
    const before = commits();
    const r = await bulk(
      "sa1",
      [
        row("ram-s", "open-source", "vertical_head", { name: "Ramcharan S" }),
        row("asha", "ai-ml", "member", { name: "Asha K" }),
        { name: "Chi Z", login: "chi", vertical: null, team: "office-bearers", designation: "Vice President", role: null },
      ],
      { includePeople: true }
    );
    expect(r.status).toBe(200);
    expect(commits()).toBe(before + 1); // the roles commit only
    expect(r.json.peopleRequest.pullNumber).toBeGreaterThan(0);
    const pr = w.fake.pull(r.json.peopleRequest.pullNumber);
    const changed = w.fake.changedFiles(pr.headRef).map((f) => f.filename).sort();
    expect(changed).toEqual(["content/club/people/ai-ml/asha.md", "content/club/people/office-bearers/chi.md", "content/club/people/open-source/ram-s.md"]);
    const text = w.fake.readText(pr.headRef, "content/club/people/office-bearers/chi.md")!;
    expect(text).toContain("name: \"Chi Z\"");
    expect(text).toContain("role: \"Vice President\"");
    expect(text).toContain("https://github.com/chi.png");
    expect(w.fake.readText("main", "content/club/people/ai-ml/asha.md")).toBeNull();
    const chi = r.json.results.find((x: any) => x.login === "chi");
    expect(chi).toMatchObject({ role: "none", people: "requested" });
  });

  it("a_head_only_gets_people_entries_for_their_own_team_and_the_rest_are_reported_skipped", async () => {
    const r = await bulk(
      "h1",
      [row("asha", "ai-ml", "member", { name: "Asha K" }), { name: "Chi Z", login: "chi", vertical: null, team: "office-bearers", designation: "President", role: null }],
      { includePeople: true }
    );
    expect(r.status).toBe(200);
    const by = Object.fromEntries(r.json.results.map((x: any) => [x.login, x.people]));
    expect(by).toEqual({ asha: "requested", chi: "skipped" });
  });

  it("with_people_entries_switched_off_no_section_request_is_opened", async () => {
    const r = await bulk("sa1", [row("asha", "ai-ml", "member")]);
    expect(r.json.peopleRequest).toBeNull();
    expect(w.fake.pulls.length).toBe(0);
  });
});

describe("move to another vertical", () => {
  const move = (login: string, body: Record<string, unknown>) => call(rolesRoute.POST as never, login, "POST", { action: "move", ...body });

  it("a_superadmin_moves_a_member_in_one_commit", async () => {
    const before = commits();
    const r = await move("sa1", { targetUsername: "m1", role: "member", fromVertical: "ai-ml", vertical: "full-stack" });
    expect(r.status).toBe(200);
    expect(commits()).toBe(before + 1);
    const roles = w.rolesOnMain();
    expect(roles.members["ai-ml"]).not.toContain("m1");
    expect(roles.members["full-stack"]).toContain("m1");
    expect(w.fake.history("main")[0].message.includes("\n")).toBe(false);
  });

  it("a_head_cannot_move_someone_into_a_vertical_they_do_not_lead", async () => {
    const before = commits();
    expect((await move("h1", { targetUsername: "m1", role: "member", fromVertical: "ai-ml", vertical: "full-stack" })).status).toBe(403);
    expect(commits()).toBe(before);
    expect(w.rolesOnMain().members["ai-ml"]).toContain("m1");
  });

  it("moving_someone_who_does_not_hold_that_role_there_is_refused", async () => {
    const r = await move("sa1", { targetUsername: "asha", role: "member", fromVertical: "ai-ml", vertical: "full-stack" });
    expect(r.status).toBe(400);
  });

  it("a_head_cannot_be_moved_into_a_vertical_that_already_has_one", async () => {
    const r = await move("sa1", { targetUsername: "h1", role: "vertical_head", fromVertical: "ai-ml", vertical: "full-stack" });
    expect(r.status).toBe(409);
    expect(w.rolesOnMain().vertical_heads["ai-ml"]).toEqual(["h1"]);
  });
});

describe("bulk review of applications: one commit for all approvals", () => {
  async function apply(login: string, vertical: string, role: string) {
    const req = new NextRequest("http://localhost:3001/api/roles/requests", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${w.fake.tokenFor(login)}` },
      body: JSON.stringify({ vertical, requestedRole: role, note: "hi" }),
    });
    const res = await requestsRoute.POST(req);
    expect(res.status).toBe(200);
    return String(((await res.json()) as any).request.id);
  }
  const decide = (login: string, decisions: unknown[]) => call(requestsRoute.PATCH as never, login, "PATCH", { decisions });

  it("three_approvals_and_a_rejection_make_one_roles_commit_and_report_each_row", async () => {
    const ids = [await apply("asha", "ai-ml", "member"), await apply("ben", "ai-ml", "member"), await apply("chi", "ai-ml", "deputy"), await apply("dev", "ai-ml", "member")];
    const before = commits();
    const r = await decide("h1", [
      { requestId: ids[0], action: "approve", expectedRole: "member", expectedVertical: "ai-ml" },
      { requestId: ids[1], action: "approve", expectedRole: "member", expectedVertical: "ai-ml" },
      { requestId: ids[2], action: "approve", assignedRole: "deputy", expectedRole: "deputy", expectedVertical: "ai-ml" },
      { requestId: ids[3], action: "reject", expectedRole: "member", expectedVertical: "ai-ml" },
    ]);
    expect(r.status).toBe(200);
    expect(commits()).toBe(before + 1);
    expect(r.json).toMatchObject({ approvedCount: 3, rejectedCount: 1, failedCount: 0 });
    const roles = w.rolesOnMain();
    expect(roles.members["ai-ml"]).toEqual(expect.arrayContaining(["asha", "ben"]));
    expect(roles.deputies["ai-ml"]).toContain("chi");
    expect(roles.members["ai-ml"]).not.toContain("dev");
    expect(w.fake.history("main")[0].message.split(/\s+/).length).toBeLessThan(25);
    expect(collabPuts().sort()).toEqual(["asha", "ben", "chi"]);
  });

  it("a_decision_the_reviewer_may_not_make_fails_alone_and_the_rest_still_go_in", async () => {
    const ok = await apply("asha", "ai-ml", "member");
    const tooHigh = await apply("ben", "ai-ml", "deputy"); // a deputy cannot approve a deputy
    const before = commits();
    const r = await decide("d1", [
      { requestId: ok, action: "approve", expectedRole: "member", expectedVertical: "ai-ml" },
      { requestId: tooHigh, action: "approve", expectedRole: "deputy", expectedVertical: "ai-ml" },
    ]);
    const byId = Object.fromEntries(r.json.results.map((x: any) => [x.requestId, x.ok]));
    expect(byId[ok]).toBe(true);
    expect(byId[tooHigh]).toBe(false);
    expect(commits()).toBe(before + 1);
    expect(w.rolesOnMain().deputies["ai-ml"]).not.toContain("ben");
  });

  it("an_application_that_changed_since_it_was_shown_is_not_approved", async () => {
    const id = await apply("asha", "ai-ml", "member");
    const before = commits();
    const r = await decide("h1", [{ requestId: id, action: "approve", expectedRole: "deputy", expectedVertical: "ai-ml" }]);
    expect(r.json.results[0].ok).toBe(false);
    expect(commits()).toBe(before);
  });

  it("only_rejections_of_issue_applications_make_no_roles_commit", async () => {
    const id = await apply("asha", "ai-ml", "member");
    const before = commits();
    const r = await decide("h1", [{ requestId: id, action: "reject", expectedRole: "member", expectedVertical: "ai-ml" }]);
    expect(r.json).toMatchObject({ rejectedCount: 1, committed: false });
    expect(commits()).toBe(before);
  });
});

describe("bulk role import: duplicates, existing People entries and refusals", () => {
  const peopleBulk = (login: string, rows: unknown[]) => bulk(login, rows, { includePeople: true });
  const person = (name: string, role: string, extra: string[] = []) => ["---", `name: "${name}"`, `role: "${role}"`, `github: "${name.toLowerCase().split(" ")[0]}"`, ...extra, "---", ""].join("\n");
  const seedPerson = (team: string, slug: string, text: string) => w.fake.push("main", { [`content/club/people/${team}/${slug}.md`]: text });

  it("a_person_listed_twice_keeps_the_first_outcome_and_still_gets_their_people_entry", async () => {
    const r = await peopleBulk("sa1", [row("asha", "ai-ml", "member", { name: "Asha K" }), row("asha", "ai-ml", "deputy", { name: "Asha K" })]);
    const mine = r.json.results.filter((x: any) => x.login === "asha");
    expect(mine.map((x: any) => x.role).sort()).toEqual(["applied", "skipped"]);
    expect(mine.find((x: any) => x.role === "applied").people).toBe("requested");
    expect(mine.find((x: any) => x.role === "skipped").message).toMatch(/Listed twice/);
    expect(w.rolesOnMain().members["ai-ml"]).toContain("asha");
    expect(w.rolesOnMain().deputies["ai-ml"] || []).not.toContain("asha");
    const pr = w.fake.pull(r.json.peopleRequest.pullNumber);
    expect(w.fake.changedFiles(pr.headRef).map((f) => f.filename)).toEqual(["content/club/people/ai-ml/asha.md"]);
  });

  it("an_existing_people_entry_keeps_its_other_fields_and_only_the_title_changes", async () => {
    seedPerson("ai-ml", "asha", person("Asha Kumar", "Member", ['photo: "/uploads/sections/club/asha-own.png"', "order: 7"]));
    const r = await peopleBulk("sa1", [row("asha", "ai-ml", "deputy", { name: "ASHA", designation: "Sub Lead" })]);
    expect(r.status).toBe(200);
    expect(r.json.results[0]).toMatchObject({ people: "requested", peopleMode: "update" });
    const pr = w.fake.pull(r.json.peopleRequest.pullNumber);
    const text = w.fake.readText(pr.headRef, "content/club/people/ai-ml/asha.md")!;
    expect(text).toContain("Asha Kumar"); // the existing name stays
    expect(text).toContain("/uploads/sections/club/asha-own.png"); // the existing photo stays
    expect(text).toMatch(/order:\s*7/);
    expect(text).toContain("Sub Lead");
    expect(text).not.toContain("github.com/asha.png");
  });

  it("an_existing_entry_already_having_that_title_is_reported_not_requested", async () => {
    seedPerson("ai-ml", "ben", person("Ben", "Member", ["order: 100"]));
    const r = await peopleBulk("sa1", [row("ben", "ai-ml", "member")]);
    expect(r.json.results[0]).toMatchObject({ people: "skipped" });
    expect(r.json.results[0].peopleNote).toMatch(/Already on the People page/);
    expect(r.json.peopleRequest).toBeNull();
  });

  it("an_existing_entry_edited_by_someone_else_meanwhile_makes_the_request_refuse", async () => {
    const path = "content/club/people/ai-ml/chi.md";
    seedPerson("ai-ml", "chi", person("Chi", "Member", ["order: 100"]));
    let fired = false;
    const off = w.fake.afterRequest((c) => {
      if (!fired && c.method === "GET" && c.path.includes("/contents/") && decodeURIComponent(c.path).includes(path)) {
        fired = true;
        w.fake.push("main", { [path]: person("Chi Z", "Member", ["order: 5"]) });
      }
    });
    const r = await peopleBulk("sa1", [row("chi", "ai-ml", "deputy", { name: "Chi", designation: "Sub Lead" })]);
    off();
    expect(fired).toBe(true);
    expect(r.json.peopleRequest).toBeNull();
    expect(r.json.peopleError).toMatch(/changed on the live site/i);
    expect(w.fake.readText("main", path)).toContain("Chi Z");
  });

  it("a_refusal_is_a_403_only_when_the_permission_flag_says_so", async () => {
    const mixed = applyBulkRoles(w.rolesOnMain(), "h1", [
      { login: "chi", vertical: "full-stack", role: "member" },
      { login: "sa2", vertical: "ai-ml", role: "member" },
    ]);
    expect(mixed.outcomes.map((o) => [o.result, o.denied === true])).toEqual([
      ["skipped", true],
      ["skipped", false], // "Already a Superadmin..." is not a permission refusal
    ]);
    const r = await bulk("h1", [row("sa2", "ai-ml", "member")]);
    expect(r.status).toBe(200);
  });
});

describe("approving an application never lowers someone's role", () => {
  async function apply(login: string, vertical: string, role: string) {
    const req = new NextRequest("http://localhost:3001/api/roles/requests", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${w.fake.tokenFor(login)}` },
      body: JSON.stringify({ vertical, requestedRole: role, note: "hi" }),
    });
    const res = await requestsRoute.POST(req);
    expect(res.status).toBe(200);
    return String(((await res.json()) as any).request.id);
  }
  const decide = (login: string, decisions: unknown[]) => call(requestsRoute.PATCH as never, login, "PATCH", { decisions });
  const approve = (id: string, role: string, vertical: string) => ({ requestId: id, action: "approve", expectedRole: role, expectedVertical: vertical });

  it("a_member_application_from_someone_who_is_already_a_deputy_there_is_refused_in_a_batch_and_alone", async () => {
    const id = await apply("asha", "ai-ml", "member");
    await w.roles("sa1", { action: "assign", targetUsername: "asha", role: "deputy", vertical: "ai-ml" });
    const before = commits();
    const r = await decide("h1", [approve(id, "member", "ai-ml")]);
    expect(r.json.results[0].ok).toBe(false);
    expect(r.json.results[0].message).toMatch(/already has a higher role/i);
    expect(commits()).toBe(before);
    expect(w.rolesOnMain().deputies["ai-ml"]).toContain("asha");
    const single = await call(requestsRoute.PATCH as never, "h1", "PATCH", { requestId: id, action: "approve", expectedRole: "member", expectedVertical: "ai-ml" });
    expect(single.status).toBe(409);
    expect(w.rolesOnMain().deputies["ai-ml"]).toContain("asha");
  });

  it("two_head_applications_for_one_vertical_in_one_batch_apply_only_the_first", async () => {
    const a = await apply("asha", "open-source", "vertical_head");
    const b = await apply("ben", "open-source", "vertical_head");
    const r = await decide("sa1", [approve(a, "vertical_head", "open-source"), approve(b, "vertical_head", "open-source")]);
    const by = Object.fromEntries(r.json.results.map((x: any) => [x.requestId, x]));
    expect(by[a].ok).toBe(true);
    expect(by[b].ok).toBe(false);
    expect(by[b].message).toMatch(/Another Head was already approved/);
    expect(w.rolesOnMain().vertical_heads["open-source"]).toEqual(["asha"]);
  });
});
