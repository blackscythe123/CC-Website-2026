// Regression + lint (EGM review 2026-11-28): gray-matter runs `---js` / `---javascript` frontmatter as code.
// Content comes from pull requests and is parsed by the CMS server (publish tokens) and deploy builds, so
// every parse must go through safeMatter (packages/content-schema/src/frontmatter.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { safeMatter, hasUnsafeFrontmatterFence } from "../../packages/content-schema/src/frontmatter.mjs";

test("safeMatter never executes frontmatter as code", () => {
  globalThis.__ccHit = 0;
  for (const fence of ["---js", "---javascript", "---coffee", "---cson", "--- js", "---json", "---toml"]) {
    assert.throws(() => safeMatter(`${fence}\n{ title: (globalThis.__ccHit = 1, "x") }\n---\nbody`), fence);
  }
  assert.equal(globalThis.__ccHit, 0);
  assert.equal(hasUnsafeFrontmatterFence("﻿---js\n"), true);
  assert.equal(hasUnsafeFrontmatterFence("---\ntitle: x\n---\n"), false);
  assert.equal(hasUnsafeFrontmatterFence("---  \r\ntitle: x\n---\n"), false);
  assert.deepEqual(safeMatter('---\ntitle: "Hi"\n---\nBody').data, { title: "Hi" });
  assert.equal(safeMatter("no frontmatter").content, "no frontmatter");
});

test("lint: no source file parses frontmatter with gray-matter directly", () => {
  const root = path.resolve(import.meta.dirname, "..", "..");
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if ([".git", "node_modules", ".next", "__integration__", "__tests__", "tests"].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.test\./.test(e.name) && !p.endsWith(path.join("content-schema", "src", "frontmatter.mjs"))) {
        const text = fs.readFileSync(p, "utf8");
        if (/(?<![A-Za-z_])matter\(/.test(text.replace(/safeMatter\(/g, ""))) offenders.push(path.relative(root, p));
      }
    }
  };
  for (const d of ["apps", "packages", "scripts"]) walk(path.join(root, d));
  assert.deepEqual(offenders, [], "use safeMatter from @coding-club/content-schema/frontmatter");
});
