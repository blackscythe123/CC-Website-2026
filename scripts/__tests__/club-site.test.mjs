// Owner decisions 2026-12-01 (club sections on the main site): the main site renders whatever the Club switched
// on in content/club/sections.json, from real content only; CI checks every club section file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CLUB_SECTION_TYPES, SECTION_TYPES } from "../../packages/content-schema/src/sections.mjs";
import { loadClubSections, loadAllEvents, loadAllProjects } from "../../packages/content-render/src/sections.ts";
import { homePages, landingCommands, fallbackRoute } from "../../packages/scrapbook-ui/src/home-pages.ts";
import { shouldDeployApp, LIVE_CONTENT_PATTERNS } from "../lib/affected-apps.mjs";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");
const fm = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n`;
const link = { title: "Guide", url: "https://example.org/g", description: "A guide", type: "video", source: "Club" };
const event = { title: "Club night", date: "2026-12-02", venue: "Lab", kind: "community", summary: "s" };
const project = { title: "Club tool", tagline: "t", summary: "s", features: ["f"], stack: ["ts"] };
const hall = { people: [{ name: "Asha" }], result: "Winner", event: "Hack", year: "2026", summary: "Won" };

function tmpContent(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-club-site-"));
  try {
    fs.mkdirSync(path.join(root, "club"), { recursive: true });
    return fn(root, (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
const on = (write, ...types) => write("club/sections.json", JSON.stringify({ version: 1, sections: types.map((type) => ({ type })) }));

test("the_club_loader_reads_only_the_sections_the_club_switched_on", () => {
  tmpContent((root, write) => {
    write("club/resources/guide.md", fm(link));
    write("club/hall-of-fame/win.md", fm({ ...hall, featured: true }));
    write("club/hackathon-calendar/hack.md", fm({ title: "Hack", date: "2026-12-02", organiser: "Host", url: "https://example.org/h" }));
    write("club/leaderboard.json", JSON.stringify({ version: 1, boards: [] }));
    assert.deepEqual(loadClubSections(root).sections, [], "no club config = nothing on");
    assert.equal(loadClubSections(root).resources.length, 0);
    on(write, "resources", "hall-of-fame");
    const club = loadClubSections(root);
    assert.deepEqual(club.sections.map((s) => s.type), ["resources", "hall-of-fame"]);
    assert.equal(club.resources.length, 1);
    assert.equal(club.hallOfFame.length, 1);
    assert.equal(club.hackathons.length, 0, "a section that is off is not loaded even if files exist");
    assert.equal(club.leaderboard, null);
  });
});

test("an_invalid_club_config_shows_nothing_instead_of_breaking_the_site", () => {
  tmpContent((root, write) => {
    write("club/resources/guide.md", fm(link));
    write("club/sections.json", JSON.stringify({ version: 1, sections: [{ type: "blogs" }] }));
    assert.deepEqual(loadClubSections(root).sections, []);
    write("club/sections.json", "{ not json");
    assert.deepEqual(loadClubSections(root).sections, []);
  });
});

test("club_events_and_projects_show_with_the_verticals_only_while_the_club_has_them_on", () => {
  tmpContent((root, write) => {
    write("club/events/night.md", fm(event));
    write("club/projects/tool.md", fm(project));
    write("verticals/ai-ml/sections.json", JSON.stringify({ version: 1, sections: [{ type: "events" }, { type: "projects" }] }));
    write("verticals/ai-ml/events/talk.md", fm({ ...event, title: "AI talk", date: "2026-12-03" }));
    write("verticals/ai-ml/projects/model.md", fm({ ...project, title: "Model" }));
    assert.deepEqual(loadAllEvents(root).map((e) => e.scope), ["ai-ml"], "club events are hidden while the club has events off");
    assert.deepEqual(loadAllProjects(root).map((p) => p.scope), ["ai-ml"]);
    on(write, "events", "projects");
    assert.deepEqual(loadAllEvents(root).map((e) => e.scope), ["club", "ai-ml"]);
    assert.deepEqual(loadAllProjects(root).map((p) => [p.scope, p.title]), [["club", "Club tool"], ["ai-ml", "Model"]]);
  });
});

test("switching_a_club_section_off_hides_it_and_its_nav_entry", () => {
  const ids = (clubSections) => homePages({ clubSections }).map(([id]) => id);
  assert.deepEqual(ids(["events", "roadmap", "people"]), ["home", "about", "verticals", "projects", "events", "blogs", "people", "roadmap", "join"], "today's site does not change");
  for (const off of ["events", "roadmap", "people"]) {
    const rest = ["events", "roadmap", "people"].filter((t) => t !== off);
    assert.ok(!ids(rest).includes(off), `${off} nav entry`);
    assert.ok(!landingCommands({ clubSections: rest }).some(([c]) => c === off), `${off} terminal command`);
  }
  assert.deepEqual(ids([]), ["home", "about", "verticals", "projects", "blogs", "join"]);
});

test("every_club_section_the_club_switches_on_gets_a_nav_entry_and_a_terminal_command", () => {
  // About feeds the main site's built-in About letter (owner request 2026-12-02), so it is not an extra page.
  const extra = CLUB_SECTION_TYPES.filter((t) => !["events", "roadmap", "people", "projects", "about"].includes(t));
  assert.ok(extra.length >= 7);
  const pages = homePages({ clubSections: [...extra].reverse() }).map(([id]) => id);
  for (const t of extra) {
    assert.ok(pages.includes(t), `${t} nav`);
    assert.ok(landingCommands({ clubSections: [t] }).some(([c]) => c === t), `${t} command`);
    assert.equal(fallbackRoute(`/${t}`), `/${t}`);
  }
  assert.equal(pages.at(-1), "join", "join stays last");
  assert.deepEqual(pages.filter((p) => extra.includes(p)), [...extra].reverse(), "extra sections follow the club's order");
  assert.equal(fallbackRoute("/roadmap"), "/#section-home");
});

test("extension_rule_every_club_section_type_has_a_main_site_renderer", () => {
  const ui = fs.readFileSync(path.join(repoRoot, "packages/scrapbook-ui/src/components/ClubSection.tsx"), "utf8");
  const blocks = ui.slice(ui.indexOf("const blocks"));
  const home = fs.readFileSync(path.join(repoRoot, "apps/main-portal/src/components/ScrollHome.tsx"), "utf8");
  const native = ["events", "projects", "roadmap", "people"];
  for (const t of CLUB_SECTION_TYPES) {
    if (native.includes(t)) assert.ok(home.includes(`section-${t}`), `ScrollHome has no ${t}`);
    else assert.ok(blocks.includes(t.includes("-") ? `'${t}'` : `${t}:`), `ClubSection has no renderer for "${t}"`);
  }
  const page = fs.readFileSync(path.join(repoRoot, "apps/main-portal/src/app/[section]/page.tsx"), "utf8");
  assert.match(page, /ClubSection/);
  assert.match(page, /notFound\(\)/);
});

test("the_club_leaderboard_is_live_and_redeploys_nothing", () => {
  assert.ok(LIVE_CONTENT_PATTERNS.some((p) => p.test("content/club/leaderboard.json")));
  assert.ok(!LIVE_CONTENT_PATTERNS.some((p) => p.test("content/club/roadmap.json")));
  for (const app of ["main-portal", "ai-ml-portal"]) assert.equal(shouldDeployApp(app, ["content/club/leaderboard.json"]).build, false, app);
  assert.equal(shouldDeployApp("main-portal", ["content/club/sections.json"]).build, true);
});

// ---- CI -----------------------------------------------------------------------------------------------------

const runValidator = (cwd) => {
  const r = spawnSync(process.execPath, [path.join(repoRoot, "scripts", "validate-content.mjs")], { cwd, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

test("ci_checks_every_club_section_file", () => {
  assert.equal(runValidator(repoRoot).status, 0, runValidator(repoRoot).out);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-club-ci-"));
  try {
    fs.cpSync(path.join(repoRoot, "content"), path.join(tmp, "content"), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, "giscus.json"), path.join(tmp, "giscus.json"));
    const club = path.join(tmp, "content", "club");
    const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(club, rel)), { recursive: true }); fs.writeFileSync(path.join(club, rel), text); };
    const remove = (rel) => fs.rmSync(path.join(club, rel), { recursive: true, force: true });
    const sample = {
      "hackathon-calendar": { title: "Hack", date: "2026-12-02", organiser: "Host", url: "https://example.org/h" },
      "senior-tapes": { title: "Tape", url: "https://example.org/t", description: "d", source: "Club" },
      "find-people": { title: "Team", url: "https://example.org/t", description: "d", buttonLabel: "Go" },
      resources: link,
      projects: project,
      "hall-of-fame": hall,
    };

    // every club item type is validated by the shared schema, and a good file passes
    for (const [type, item] of Object.entries(sample)) {
      write(`${type}/zz-ok.md`, fm(item));
      assert.equal(runValidator(tmp).status, 0, `${type}: ${runValidator(tmp).out}`);
      write(`${type}/zz-ok.md`, fm({ ...item, surprise: "x" }));
      assert.notEqual(runValidator(tmp).status, 0, `${type} accepted an unknown field`);
      remove(`${type}/zz-ok.md`);
      write(`${type}/notes.txt`, "x");
      assert.match(runValidator(tmp).out, /Only <slug>\.md files/, type);
      remove(type);
    }
    assert.equal(runValidator(tmp).status, 0, runValidator(tmp).out);

    // club config
    const original = fs.readFileSync(path.join(club, "sections.json"), "utf8");
    write("sections.json", JSON.stringify({ version: 1, sections: [{ type: "blogs" }] }));
    assert.match(runValidator(tmp).out, /content\/club\/sections\.json/);
    write("sections.json", JSON.stringify({ version: 1, sections: CLUB_SECTION_TYPES.map((type) => ({ type })) }));
    assert.equal(runValidator(tmp).status, 0, runValidator(tmp).out);
    write("sections.json", original);

    // club leaderboard and Q&A
    write("leaderboard.json", JSON.stringify({ version: 1, boards: [{ id: "a", title: "A", period: "p", entries: [{ id: "x", name: "X", score: 1 }, { id: "x", name: "Y", score: 2 }] }] }));
    assert.match(runValidator(tmp).out, /content\/club\/leaderboard\.json/);
    remove("leaderboard.json");
    write("q-and-a.json", JSON.stringify({ version: 1, introduction: "Hi", guidance: "Be kind", thread: "x" }));
    assert.match(runValidator(tmp).out, /content\/club\/q-and-a\.json/);
    write("q-and-a.json", JSON.stringify({ version: 1, introduction: "Ask us.", guidance: "Add context." }));
    assert.equal(runValidator(tmp).status, 0, runValidator(tmp).out);
    remove("q-and-a.json");

    // markdown in an unknown club folder, and a stray file in a people team folder
    write("nonsense/x.md", fm({ title: "x" }));
    assert.match(runValidator(tmp).out, /Markdown is not allowed here/);
    remove("nonsense");
    write("people/pr/stray.txt", "x");
    assert.match(runValidator(tmp).out, /Only <slug>\.md files/);
    remove("people/pr/stray.txt");

    // at most three featured people across the club's Hall of Fame
    for (const n of [1, 2]) write(`hall-of-fame/zz-${n}.md`, fm({ ...hall, featured: true, people: [{ name: "A" }, { name: "B" }] }));
    assert.match(runValidator(tmp).out, /content\/club\/hall-of-fame\/[\s\S]*at most 3 people.*4/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("ci_item_directories_come_from_the_section_registry", () => {
  const src = fs.readFileSync(path.join(repoRoot, "scripts/validate-content.mjs"), "utf8");
  const line = src.split("\n").filter((l) => /^const SECTION_ITEM_DIR/.test(l)).join("");
  assert.match(line, /new RegExp\(/, "item folder pattern is derived from SECTION_TYPES, not a hand-written list");
  for (const t of Object.keys(SECTION_TYPES)) assert.doesNotMatch(line, new RegExp(`\\|${t}\\|`), `${t} is hard-coded`);
});

test("pages_of_a_club_section_that_is_off_are_not_found", () => {
  const read = (f) => fs.readFileSync(path.join(repoRoot, "apps/main-portal/src", f), "utf8");
  for (const [file, type] of [["app/events/page.tsx", "events"], ["app/people/page.tsx", "people"]]) {
    const page = read(file);
    assert.match(page, new RegExp(`isClubSectionOn\\("${type}"\\)`), file);
    assert.match(page, /notFound\(\)/, file);
  }
  assert.match(read("lib/sections.ts"), /export function isClubSectionOn/);
});
