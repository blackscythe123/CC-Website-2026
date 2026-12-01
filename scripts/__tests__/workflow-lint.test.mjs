// Lints .github/workflows/content-ci.yml (plain string checks, no YAML dependency). Each rule guards a
// supply-chain / least-privilege fix: a regression here fails CI before it can reach the deploy job.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const text = fs.readFileSync(path.join(root, ".github", "workflows", "content-ci.yml"), "utf8").split("\r\n").join("\n");
const lines = text.split("\n");

/** { name -> lines } for each job under `jobs:` (jobs sit at two-space indent). */
function jobs() {
  const start = lines.findIndex((l) => l === "jobs:");
  assert.ok(start !== -1, "workflow has a jobs: section");
  const out = {};
  let current = null;
  for (const line of lines.slice(start + 1)) {
    const m = line.match(/^ {2}([a-z0-9-]+):\s*$/);
    if (m) {
      current = m[1];
      out[current] = [];
    } else if (current) {
      out[current].push(line);
    }
  }
  return out;
}

/** Lines of the job-level `env:` block (four-space indent), not step-level env blocks. */
function jobEnv(jobLines) {
  const i = jobLines.findIndex((l) => /^ {4}env:\s*$/.test(l));
  if (i === -1) return [];
  const block = [];
  for (const l of jobLines.slice(i + 1)) {
    if (/^ {6}\S/.test(l) || l.trim() === "") block.push(l);
    else break;
  }
  return block;
}

test("workflow: no floating @latest tool installs", () => {
  assert.doesNotMatch(text, /@latest\b/);
});

test("workflow: the Vercel CLI is pinned to an exact version", () => {
  const installs = lines.filter((l) => /npm (install|i)\b.*\bvercel@/.test(l));
  assert.ok(installs.length > 0, "deploy job installs the Vercel CLI");
  for (const l of installs) assert.match(l, /vercel@\d+\.\d+\.\d+\s*$/, `not pinned: ${l.trim()}`);
});

test("workflow: every job declares least-privilege permissions", () => {
  const all = jobs();
  assert.ok(Object.keys(all).length >= 3);
  for (const [name, body] of Object.entries(all)) {
    const idx = body.findIndex((l) => /^ {4}permissions:\s*$/.test(l));
    assert.notEqual(idx, -1, `job ${name} has no permissions block`);
    assert.match(body[idx + 1] ?? "", /^ {6}contents: read\s*$/, `job ${name} must grant only contents: read (plus what it needs)`);
    assert.doesNotMatch(body.join("\n"), /^ {6}[a-z-]+: write\s*$/m, `job ${name} must not grant write permissions`);
  }
});

test("workflow: VERCEL_TOKEN is never a job-level env, only on the steps that call the Vercel API", () => {
  for (const [name, body] of Object.entries(jobs())) {
    assert.doesNotMatch(jobEnv(body).join("\n"), /VERCEL_TOKEN/, `job ${name} exposes VERCEL_TOKEN to every step`);
  }
  assert.doesNotMatch(text, /^env:/m, "no workflow-level env");
  // vercel build runs the apps' build scripts: it must not receive the token.
  const buildLine = lines.findIndex((l) => /run: vercel build\b/.test(l));
  assert.notEqual(buildLine, -1);
  assert.doesNotMatch(lines[buildLine], /VERCEL_TOKEN/);
  const stepStart = lines.slice(0, buildLine).lastIndexOf(lines.slice(0, buildLine).reverse().find((l) => /^ {6}- /.test(l)));
  assert.doesNotMatch(lines.slice(stepStart, buildLine + 1).join("\n"), /VERCEL_TOKEN/);
});

test("workflow: installs use the lockfile as-is", () => {
  assert.doesNotMatch(text, /frozen-lockfile=false/);
  const installs = lines.filter((l) => /pnpm install/.test(l));
  assert.ok(installs.length > 0);
  for (const l of installs) assert.match(l, /--frozen-lockfile\b/);
});

// Owner decision 2026-12-01: CI kept no build cache, so every run rebuilt all apps cold (~140 s). Next 16 writes
// its Turbopack cache to apps/<app>/.next/cache; it must be restored before the build smoke test.
test("workflow: the build smoke test restores the Next.js build cache first", () => {
  const build = lines.findIndex((l) => /run: pnpm run build\b/.test(l));
  const cache = lines.findIndex((l) => /uses: actions\/cache@v\d+/.test(l));
  assert.notEqual(cache, -1, "an actions/cache step is required");
  assert.ok(cache < build, "the cache must be restored before the build runs");
  const step = lines.slice(cache, build).join("\n");
  assert.match(step, /apps\/\*\/\.next\/cache/, "cache every app's .next/cache");
  assert.match(step, /hashFiles\('pnpm-lock\.yaml'\)/, "a dependency change starts a fresh cache");
  assert.match(step, /restore-keys:/, "fall back to the latest cache when only source files changed");
  assert.doesNotMatch(step, /\.next\/(standalone|server|static)\b/, "only the build cache, never build output");
});

// Owner decision 2026-12-01: deploy jobs reuse the build cache the check job just saved for the same commit.
// Restore only (no save), and with the identical path and key, or GitHub treats it as a different cache.
test("workflow: deploy builds restore the check job's Next.js cache without saving their own", () => {
  const build = lines.findIndex((l) => /run: vercel build\b/.test(l));
  const restore = lines.findIndex((l) => /uses: actions\/cache\/restore@v\d+/.test(l));
  assert.notEqual(restore, -1, "deploy job restores the build cache");
  assert.ok(restore < build, "restore before vercel build");
  const step = lines.slice(restore, build).join("\n");
  const save = lines.slice(lines.findIndex((l) => /uses: actions\/cache@v\d+/.test(l))).join("\n");
  const keyOf = (s) => /key: (\$\{\{ runner\.os \}\}-nextjs-[^\n]+)/.exec(s)?.[1];
  assert.equal(keyOf(step), keyOf(save), "same key as the check job's cache");
  assert.match(step, /path: apps\/\*\/\.next\/cache/, "same path as the check job's cache");
  assert.doesNotMatch(lines.slice(build).join("\n"), /uses: actions\/cache@/, "deploy jobs never save a cache");
});
