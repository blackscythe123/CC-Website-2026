import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The repo (owner/name) and the CMS URL live only in content/club/site.json. Every app, package and script
// reads it from there, so moving the repo to the club organisation is a one-file change.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SKIP_DIRS = new Set(["node_modules", ".next", ".turbo", "dist", "coverage", ".vercel", "__snapshots__"]);
const SOURCE_EXT = /\.(?:[cm]?[jt]sx?|json|css|md|mdx|ya?ml|py|ps1|sh)$/;
// Not the GitHub user "blackscythe123" (a legitimate superadmin fallback): only the repo name and the CMS host.
const BANNED = ["CC-Website-2026", "cc-cms-studio.vercel.app", "cms.ssncc.in"];
// This file names the literals it bans.
const SELF = "scripts/__tests__/single-source-config.test.mjs";

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (SOURCE_EXT.test(entry.name)) yield full;
  }
}

test("site.json is the only place that names the repo and the CMS URL", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "content/club/site.json")), "content/club/site.json is missing");

  const offenders = [];
  for (const top of ["apps", "packages", "scripts"]) {
    for (const file of walk(path.join(ROOT, top))) {
      const rel = path.relative(ROOT, file).split(path.sep).join("/");
      if (rel === SELF) continue;
      const text = fs.readFileSync(file, "utf8");
      for (const literal of BANNED) if (text.includes(literal)) offenders.push(`${rel}: ${literal}`);
    }
  }
  assert.deepEqual(offenders, [], `Read these from content/club/site.json instead:\n${offenders.join("\n")}`);
});
