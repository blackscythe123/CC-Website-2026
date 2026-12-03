// Rule (bug 2026-12-03, PRs #111/#112): a test must never depend on what a Head, Office Bearer or member has
// chosen in the CMS. The OSS Head switched Hall of Fame off in the Studio and CI failed, because a test read the
// live content/verticals/open-source/sections.json and demanded it stay on. Content is CMS-managed: tests use their
// own sample files (a temp folder or an inline object), never the repo's live section content.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const SELF = "scripts/__tests__/tests-never-pin-live-content.test.mjs";

// Files the CMS edits: section lists, JSON sections and item folders, posts and tracks.
const EDITABLE = String.raw`(sections|about|leaderboard|roadmap|q-and-a)\.json|(events|projects|hall-of-fame|hackathon-calendar|senior-tapes|find-people|resources|people|posts|tracks)\b`;
const SCOPE = String.raw`content/(verticals/([a-z0-9-]+|\$\{[^}]+\})|club)/`;
// A read of the repo's own file (fs call or URL), not a path string handed to a pure function.
const READ = /(readFileSync|existsSync|readdirSync|statSync|new URL)\s*\(/;
const LIVE = new RegExp(SCOPE + "(" + EDITABLE + ")");
const LIVE_ROOT = /new URL\(\s*['"`](\.\.\/)+content\/verticals\/['"`]/;

function testFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== "node_modules" && e.name !== ".next") out.push(...testFiles(rel));
    } else if (/\.test\.(m?js|ts|tsx)$/.test(e.name) && rel !== SELF) out.push(rel);
  }
  return out;
}

export function liveContentReads(source) {
  const lines = source.split(/\r?\n/).map((line, i) => ({ line: line.trim(), n: i + 1 }));
  const direct = lines.filter(({ line }) => (READ.test(line) && LIVE.test(line)) || LIVE_ROOT.test(line));
  // A path kept in a variable first (const file = `content/verticals/${v}/about.json`), then read through it.
  const viaVariable = lines.filter(({ line, n }) => {
    const m = line.match(/^(?:const|let|var)\s+(\w+)\s*=\s*['"`]([^'"`]*)['"`]/);
    if (!m || !LIVE.test(m[2])) return false;
    const use = new RegExp(String.raw`\b(readFileSync|existsSync|readdirSync|statSync|read)\s*\([^)]*\b${m[1]}\b`);
    return lines.some((l) => l.n > n && use.test(l.line));
  });
  return [...direct, ...viaVariable].sort((a, b) => a.n - b.n);
}

test("the_lint_catches_a_test_reading_live_cms_content", () => {
  assert.equal(liveContentReads(`const c=JSON.parse(fs.readFileSync(path.join(repoRoot,"content/verticals/open-source/sections.json"),"utf8"));`).length, 1);
  assert.equal(liveContentReads("assert.ok(fs.existsSync(path.join(root, `content/verticals/${v}/about.json`)));").length, 1);
  assert.equal(liveContentReads(`const r=new URL('../../../content/verticals/',import.meta.url);`).length, 1);
  assert.equal(liveContentReads("const file = `content/verticals/${v}/about.json`;\nconst r = JSON.parse(read(file));").length, 1);
  // Pure path strings and site-wide config are fine.
  assert.equal(liveContentReads(`assert.equal(parseSectionPath("content/verticals/ai-ml/about.json")?.type, "about");`).length, 0);
  assert.equal(liveContentReads(`JSON.parse(fs.readFileSync(path.join(root, "content/club/portals.json"), "utf8"))`).length, 0);
});

test("no_test_depends_on_what_the_cms_has_chosen", () => {
  const hits = [];
  for (const dir of ["scripts/__tests__", "packages", "apps"]) {
    for (const f of testFiles(dir)) for (const h of liveContentReads(fs.readFileSync(path.join(root, f), "utf8"))) hits.push(`${f}:${h.n}  ${h.line.slice(0, 140)}`);
  }
  assert.deepEqual(hits, [], "Use a sample file in a temp folder instead of the repo's live CMS content:\n" + hits.join("\n"));
});
