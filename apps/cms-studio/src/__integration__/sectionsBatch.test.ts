import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, PNG_B64, type World } from "./harness";
import { itemFileText, studioSeal } from "@/lib/sections-pipeline";
import { itemFingerprint } from "@/lib/itemFingerprint";

// Batch editing (2026-11-29): many item changes of one scope and type are ONE request (one commit, one pull
// request, one publish). Seed roles (harness): superadmins sa1, sa2; ai-ml Head h1; full-stack Head h2.
let w: World;
const person = (name: string) => ({ name, role: "Member", github: name.toLowerCase() });
const event = (title: string, over: Record<string, unknown> = {}) => ({
  title,
  date: "2026-12-02",
  time: "17:30",
  venue: "Main hall",
  kind: "community",
  summary: "A club event.",
  ...over,
});
const peopleChange = (team: string, slug: string, name = "Asha", mode: "save" | "delete" = "save", create = true) =>
  mode === "delete"
    ? { target: { scope: "club", type: "people", team }, mode, slug }
    : { target: { scope: "club", type: "people", team }, mode, slug, frontmatter: person(name), body: "", create };
const eventChange = (slug: string, title = "Talk", over: Record<string, unknown> = {}, create = true, scope = "ai-ml") => ({
  target: { scope, type: "events" },
  mode: "save",
  slug,
  frontmatter: event(title, over),
  body: "Details.",
  create,
});
const eventDelete = (slug: string) => ({ target: { scope: "ai-ml", type: "events" }, mode: "delete", slug });
const batch = (login: string, changes: unknown[]) => w.call(login, "POST", "/api/sections", { changes });
const publish = (login: string, pull: number, sha?: string) =>
  w.call(login, "POST", "/api/sections/publish", { pullNumber: pull, expectedHeadSha: sha ?? w.fake.headSha(pull) });
const EV = (slug: string) => `content/verticals/ai-ml/events/${slug}.md`;
const mainCommits = () => w.fake.history("main").length;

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

/** Publish two events one by one so later batches have something to edit or remove. */
async function seedTwoEvents() {
  for (const slug of ["alpha", "beta"]) {
    const r = await w.call("h1", "POST", "/api/sections", { change: eventChange(slug, slug) });
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
  }
}

describe("sections batch: many changes, one request", () => {
  it("three_people_across_two_teams_save_and_publish_as_one_commit_on_main", async () => {
    const before = mainCommits();
    const r = await batch("sa1", [peopleChange("pr", "asha"), peopleChange("ai-ml", "ben", "Ben"), peopleChange("full-stack", "chi", "Chi")]);
    expect(r.status).toBe(200);
    expect(r.json.branch).toMatch(/^section\/club\/people-batch-\d+$/);
    expect(w.fake.pull(r.json.pullNumber).title).toBe("feat(club): update people: add 3");
    expect(r.json.request.check).toMatchObject({ ok: true, kind: "content", type: "people" });
    expect(r.json.request.check.items).toHaveLength(3);
    expect(w.fake.changedFiles(r.json.branch).map((f) => f.filename).sort()).toEqual([
      "content/club/people/ai-ml/ben.md",
      "content/club/people/full-stack/chi.md",
      "content/club/people/pr/asha.md",
    ]);
    expect(w.fake.readText("main", "content/club/people/pr/asha.md")).toBeNull();
    const p = await publish("sa1", r.json.pullNumber);
    expect(p.status).toBe(200);
    expect(mainCommits()).toBe(before + 1);
    expect(w.fake.readText("main", "content/club/people/ai-ml/ben.md")).toContain('"Ben"');
    expect(w.fake.readText("main", "content/club/people/full-stack/chi.md")).toContain('"Chi"');
    expect(w.fake.readText("main", "content/club/people/pr/asha.md")).toContain('"Asha"');
    const msg = w.fake.history("main")[0].message;
    expect(msg.split("\n")[0]).toBe(`feat(club): update people (3 changes) (#${r.json.pullNumber})`);
    expect(msg).toContain("Authored-by: @sa1 <sa1@users.noreply.github.com>");
    expect(msg).toContain("Section-edited-by: @sa1 <sa1@users.noreply.github.com> (superadmin)");
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("a_batch_can_mix_adding_editing_and_removing_and_the_title_says_so", async () => {
    await seedTwoEvents();
    const r = await batch("h1", [eventChange("gamma", "Gamma"), eventChange("alpha", "Alpha 2", {}, false), eventDelete("beta")]);
    expect(r.status).toBe(200);
    expect(w.fake.pull(r.json.pullNumber).title).toBe("feat(ai-ml): update events: add 1, edit 1, remove 1");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.readText("main", EV("gamma"))).toContain("Gamma");
    expect(w.fake.readText("main", EV("alpha"))).toContain("Alpha 2");
    expect(w.fake.readText("main", EV("beta"))).toBeNull();
  });

  it("a_vertical_head_cannot_batch_another_verticals_team_and_nothing_is_written", async () => {
    const tip = w.mainTip();
    const r = await batch("h1", [peopleChange("ai-ml", "ben", "Ben"), peopleChange("full-stack", "chi", "Chi")]);
    expect(r.status).toBe(403);
    expect(r.json.error).toMatch(/chi/);
    expect(w.fake.branches("section/")).toEqual([]);
    expect(w.mainTip()).toBe(tip);
    // their own team is fine, several people at once
    expect((await batch("h1", [peopleChange("ai-ml", "ben", "Ben"), peopleChange("ai-ml", "dee", "Dee")])).status).toBe(200);
  });

  it("mixed_types_or_scopes_in_one_batch_are_refused", async () => {
    const tip = w.mainTip();
    const project = { target: { scope: "ai-ml", type: "projects" }, mode: "save", slug: "p", frontmatter: { title: "P", summary: "S", status: "active" }, body: "", create: true };
    expect((await batch("h1", [eventChange("a"), project])).status).toBe(400);
    expect((await batch("sa1", [eventChange("a"), eventChange("b", "B", {}, true, "full-stack")])).status).toBe(400);
    expect((await batch("sa1", [eventChange("a"), eventChange("b", "B", {}, true, "club")])).status).toBe(400);
    expect((await batch("sa1", [eventChange("a"), eventChange("a", "Again")])).status).toBe(400);
    expect(w.fake.branches("section/")).toEqual([]);
    expect(w.mainTip()).toBe(tip);
  });

  it("a_json_section_or_sections_config_cannot_ride_in_a_batch", async () => {
    const board = { version: 1, boards: [] };
    const json = { target: { scope: "ai-ml", type: "leaderboard" }, mode: "json", data: board };
    const cfg = { target: { scope: "ai-ml", type: "sections" }, mode: "config", data: { version: 1, sections: [] } };
    expect((await batch("h1", [eventChange("a"), json])).status).toBe(400);
    expect((await batch("h1", [eventChange("a"), cfg])).status).toBe(400);
    expect((await batch("h1", [json, json])).status).toBe(400);
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("one_invalid_item_refuses_the_whole_batch_names_it_and_writes_nothing", async () => {
    const tip = w.mainTip();
    const r = await batch("h1", [eventChange("fine"), eventChange("broken", "Broken", { registrationUrl: "javascript:alert(1)" })]);
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/“broken”/);
    expect(w.fake.branches("section/")).toEqual([]);
    expect(w.mainTip()).toBe(tip);
    // an edit of something that isn't published names it too
    const missing = await batch("h1", [eventChange("fine"), eventChange("ghost", "Ghost", {}, false)]);
    expect(missing.status).toBe(404);
    expect(missing.json.error).toMatch(/“ghost”/);
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("an_empty_batch_or_one_that_changes_nothing_is_refused", async () => {
    expect((await batch("h1", [])).status).toBe(400);
    await seedTwoEvents();
    const same = await batch("h1", [{ ...eventChange("alpha", "alpha", {}, false), body: "Details." }]);
    expect(same.json.error).toBe("Nothing changed.");
    const two = await batch("h1", [eventChange("alpha", "alpha", {}, false), eventChange("beta", "beta", {}, false)]);
    expect(two.status).toBe(400);
    expect(two.json.error).toBe("Nothing changed.");
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("more_than_thirty_changes_are_refused", async () => {
    const many = Array.from({ length: 31 }, (_, i) => eventChange(`e${i}`, `E${i}`));
    expect((await batch("h1", many)).status).toBe(400);
    expect(w.fake.branches("section/")).toEqual([]);
  });

  it("a_batch_of_only_removals_publishes_with_a_chore_subject", async () => {
    await seedTwoEvents();
    const r = await batch("h1", [eventDelete("alpha"), eventDelete("beta")]);
    expect(r.status).toBe(200);
    expect(w.fake.pull(r.json.pullNumber).title).toBe("chore(ai-ml): update events: remove 2");
    expect((await publish("h1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.history("main")[0].message.split("\n")[0]).toBe(`chore(ai-ml): update events (2 changes) (#${r.json.pullNumber})`);
    expect(w.fake.readText("main", EV("alpha"))).toBeNull();
    expect(w.fake.readText("main", EV("beta"))).toBeNull();
  });

  it("a_change_on_main_to_any_one_item_blocks_publishing_the_whole_batch", async () => {
    await seedTwoEvents();
    const r = await batch("h1", [eventChange("alpha", "Alpha 2", {}, false), eventChange("beta", "Beta 2", {}, false)]);
    const other = await w.call("sa1", "POST", "/api/sections", { change: eventChange("beta", "Beta other", {}, false) });
    expect((await publish("sa1", other.json.pullNumber)).status).toBe(200);
    const stale = await publish("h1", r.json.pullNumber);
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe("stale");
    expect(stale.json.error).toMatch(/“beta”/);
    expect(w.fake.readText("main", EV("alpha"))).not.toContain("Alpha 2");
  });

  it("a_push_after_the_studio_commit_blocks_a_batch_through_the_seal", async () => {
    const r = await batch("h1", [eventChange("a"), eventChange("b", "B")]);
    w.fake.push(r.json.branch, { [EV("sneaky")]: itemFileText(event("Sneaky"), "") }, { author: "h1" });
    const p = await publish("h1", r.json.pullNumber);
    expect(p.status).toBe(403);
    expect(w.fake.readText("main", EV("a"))).toBeNull();
  });

  it("publishing_checks_each_authors_permission_for_every_item_at_publish_time", async () => {
    const r = await batch("sa1", [peopleChange("pr", "asha"), peopleChange("ai-ml", "ben", "Ben")]);
    // h1 (Head of ai-ml only) may not publish a request that also touches the pr team
    const p = await publish("h1", r.json.pullNumber);
    expect(p.status).toBe(403);
    expect(w.fake.readText("main", "content/club/people/ai-ml/ben.md")).toBeNull();
  });

  it("batched_pictures_travel_with_their_items_and_are_published_together", async () => {
    const r = await batch("sa1", [
      { ...eventChange("a", "A"), images: [{ field: "poster", filename: "a.png", base64: PNG_B64 }] },
      { ...eventChange("b", "B"), images: [{ field: "poster", filename: "b.png", base64: PNG_B64 }] },
      eventChange("c", "C"),
    ]);
    expect(r.status).toBe(200);
    const files = w.fake.changedFiles(r.json.branch).map((f) => f.filename);
    expect(files.filter((f) => f.startsWith("apps/main-portal/public/uploads/sections/ai-ml/"))).toHaveLength(2);
    expect(files).toHaveLength(5);
    expect((await publish("sa1", r.json.pullNumber)).status).toBe(200);
    const posters = ["a", "b"].map((s) => /poster: "([^"]+)"/.exec(w.fake.readText("main", EV(s))!)![1]);
    expect(new Set(posters).size).toBe(2);
    for (const poster of posters) expect(w.fake.readFile("main", `apps/main-portal/public${poster}`)).not.toBeNull();
  });

  it("a_picture_that_no_item_uses_is_not_published", async () => {
    const branch = "section/ai-ml/events-batch-123456";
    w.fake.createBranch(branch);
    const upload = "apps/main-portal/public/uploads/sections/ai-ml/stray-abc.png";
    const sha = w.fake.push(
      branch,
      { [EV("a")]: itemFileText(event("A"), ""), [EV("b")]: itemFileText(event("B"), ""), [upload]: Buffer.from(PNG_B64, "base64") },
      { author: "sa1", message: "feat(ai-ml): forged" }
    );
    const pr = w.fake.openPull({ author: "sa1", head: branch, title: "feat(ai-ml): update events: add 2", body: `<!-- cms-section-seal:${studioSeal(branch, sha)} -->` });
    const p = await publish("sa1", pr.number, sha);
    expect(p.status).toBe(409);
    expect(p.json.error).toMatch(/not used/);
    expect(w.fake.readText("main", EV("a"))).toBeNull();
  });

  it("a_batch_of_one_behaves_like_a_single_change", async () => {
    const r = await batch("h1", [eventChange("solo", "Solo")]);
    expect(r.status).toBe(200);
    expect(r.json.branch).toMatch(/^section\/ai-ml\/events-solo-\d+$/);
    expect(w.fake.pull(r.json.pullNumber).title).toBe("feat(ai-ml): add events solo");
  });
});

describe("sections batch: stale pending changes, request cost and picture use", () => {
  const baseOf = (title: string) => itemFingerprint(event(title), "Details.");

  it("an_edit_staged_from_an_older_version_is_refused_naming_the_item_and_writes_nothing", async () => {
    await seedTwoEvents();
    const tip = w.mainTip();
    const stale = await batch("h1", [{ ...eventChange("alpha", "Mine", {}, false), base: baseOf("old title") }, eventChange("gamma", "Gamma")]);
    expect(stale.status).toBe(409);
    expect(stale.json.error).toMatch(/“alpha”/);
    expect(stale.json.error).toMatch(/changed on the live site/);
    expect(w.fake.branches("section/")).toEqual([]);
    expect(w.mainTip()).toBe(tip);
    const ok = await batch("h1", [{ ...eventChange("alpha", "Mine", {}, false), base: baseOf("alpha") }, eventChange("gamma", "Gamma")]);
    expect(ok.status).toBe(200);
  });

  it("a_removal_staged_from_an_older_version_is_refused_and_an_add_that_now_exists_is_refused", async () => {
    await seedTwoEvents();
    const gone = await batch("h1", [{ ...eventDelete("beta"), base: baseOf("old") }, eventChange("gamma", "G")]);
    expect(gone.status).toBe(409);
    expect(gone.json.error).toMatch(/“beta”/);
    const added = await batch("h1", [{ ...eventChange("alpha", "Again"), base: null }, eventChange("gamma", "G")]);
    expect(added.status).toBe(409);
    expect(added.json.error).toMatch(/“alpha”.*already exists/);
    expect(w.fake.branches("section/")).toEqual([]);
    expect((await batch("h1", [{ ...eventDelete("beta"), base: baseOf("beta") }, eventChange("gamma", "G")])).status).toBe(200);
  });

  it("publishing_a_thirty_item_batch_makes_at_most_one_compare_call", async () => {
    const many = Array.from({ length: 30 }, (_, i) => eventChange(`e${i}`, `E${i}`));
    const r = await batch("sa1", many);
    expect(r.status).toBe(200);
    const before = w.fake.requests((q) => q.path.includes("/compare/")).length;
    expect((await publish("sa1", r.json.pullNumber)).status).toBe(200);
    expect(w.fake.requests((q) => q.path.includes("/compare/")).length - before).toBeLessThanOrEqual(1);
  });

  it("a_picture_used_only_in_a_different_items_text_is_not_published", async () => {
    const branch = "section/ai-ml/events-batch-123457";
    w.fake.createBranch(branch);
    const upload = "apps/main-portal/public/uploads/sections/ai-ml/stray-abc.png";
    const sha = w.fake.push(
      branch,
      { [EV("a")]: itemFileText(event("A"), "![x](/uploads/sections/ai-ml/stray-abc.png)"), [EV("b")]: itemFileText(event("B"), ""), [upload]: Buffer.from(PNG_B64, "base64") },
      { author: "sa1", message: "feat(ai-ml): forged" }
    );
    const pr = w.fake.openPull({ author: "sa1", head: branch, title: "feat(ai-ml): update events: add 2", body: `<!-- cms-section-seal:${studioSeal(branch, sha)} -->` });
    const p = await publish("sa1", pr.number, sha);
    expect(p.status).toBe(409);
    expect(p.json.error).toMatch(/not used/);
    expect(w.fake.readText("main", EV("a"))).toBeNull();
  });
});
