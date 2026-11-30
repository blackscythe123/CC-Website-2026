// Regressions from the 2026-11-28 bug scan of apps/main-portal.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { homePages, landingCommands, fallbackRoute } from "../../apps/main-portal/src/lib/home-pages.ts";

const src = path.resolve(import.meta.dirname, "../../apps/main-portal/src");
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");
const none = { projects: false, events: false, people: false, roadmap: false };
const all = { projects: true, events: true, people: true, roadmap: true };

test("landing terminal only offers sections that exist", () => {
  assert.deepEqual(landingCommands(none).map(([c]) => c), ["about", "verticals", "projects", "events", "blogs", "people", "roadmap", "join"]);
  assert.deepEqual(landingCommands(all).map(([c]) => c),
    ["about", "verticals", "projects", "events", "blogs", "people", "roadmap", "join"]);
  // every offered command is either a home section or a real page
  const ids = homePages(all).map(([id]) => id);
  for (const [c] of landingCommands(all)) assert.ok(ids.includes(c), c);
});

test("a missing home section falls back to a page that exists, never /roadmap or /about", () => {
  assert.equal(fallbackRoute("/events"), "/events");
  assert.equal(fallbackRoute("/section-people"), "/people");
  assert.equal(fallbackRoute("/roadmap"), "/#section-home");
  assert.equal(fallbackRoute("/about"), "/#section-home");
  assert.match(read("components/ScrollHome.tsx"), /fallbackRoute\(route\)/);
  assert.match(read("components/Landing.tsx"), /landingCommands\(available\)/);
});

test("landing has no dead hidden markup", () => {
  const landing = read("components/Landing.tsx");
  assert.doesNotMatch(landing, /landing-teaser|landing-nav|mailto:|07 verticals|#verticals/);
});

test("the people page has an empty state like events and projects", () => {
  assert.match(read("app/people/page.tsx"), /teams\.length\?/);
});

test("the vertical count is never hardcoded in the main site", () => {
  const bad = /\b(8|eight|nine)\s+(engineering\s+)?(verticals|communities)\b/i;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : /\.(tsx?|css)$/.test(e.name) ? [path.join(d, e.name)] : []);
  for (const f of walk(src)) assert.doesNotMatch(fs.readFileSync(f, "utf8"), bad, f);
});

test("blog index pluralises, is honest about its pills and has an empty state", () => {
  const blog = read("app/blog/page.tsx") + read("components/BlogFeed.tsx");
  assert.match(blog, /=== 1 \? "article" : "articles"/);
  assert.doesNotMatch(blog, /Filter by Wing/);
  assert.match(blog, /posts\.length === 0/);
});

test("the navbar marks Blogs active on /blog/... pages", () => {
  assert.match(read("components/SiteNavbar.tsx"), /seg==='blog'\?'blogs'/);
});

test("post links: only http(s) links open a new tab", async () => {
  const { sanitizePostHtml } = await import("../../apps/main-portal/src/lib/posts.ts");
  const out = sanitizePostHtml('<a href="#intro">a</a> <a href="/x">b</a> <a href="https://e.com">c</a> <a href="mailto:a@b.co">d</a>');
  const tag = (t) => out.match(new RegExp(`<a [^>]*>${t}</a>`))[0];
  assert.doesNotMatch(tag("a"), /target=/);
  assert.doesNotMatch(tag("b"), /target=/);
  assert.match(tag("c"), /target="_blank"/);
  assert.doesNotMatch(tag("d"), /target=/);
});

test("post listing skips files getPost cannot open", async () => {
  const { getAllPosts } = await import("../../apps/main-portal/src/lib/posts.ts");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-posts-"));
  const cwd = path.join(root, "apps", "x");
  fs.mkdirSync(cwd, { recursive: true });
  const dir = path.join(root, "content", "verticals", "ai-ml", "posts");
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ["good-post.md", "Bad Name.md", "UPPER.md", "under_score.md"]) fs.writeFileSync(path.join(dir, f), "---\ntitle: T\n---\nbody");
  const prev = process.cwd();
  process.chdir(cwd);
  try { assert.deepEqual(getAllPosts().map((p) => p.slug), ["good-post"]); }
  finally { process.chdir(prev); fs.rmSync(root, { recursive: true, force: true }); }
});
