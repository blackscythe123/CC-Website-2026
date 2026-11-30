// Regression (EGM scan 2026-11-28): GitHub uses the last matching CODEOWNERS line, and vertical lines listed only
// the Head and Deputies, so Superadmins stopped owning that content. CODEOWNERS must match roles.json.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const roles = JSON.parse(fs.readFileSync(path.join(root, "content/club/roles.json"), "utf8"));
const lines = fs.readFileSync(path.join(root, ".github/CODEOWNERS"), "utf8").split(/\r?\n/);

// Owner decision 2026-11-30: any code change needs the repository maintainer (site.json repo owner) only.
test("code (everything outside content/) is owned by the repository maintainer alone", () => {
  const site = JSON.parse(fs.readFileSync(path.join(root, "content/club/site.json"), "utf8"));
  const rules = lines.filter((l) => l.trim() && !l.startsWith("#"));
  assert.deepEqual(rules.filter((l) => !l.startsWith("content/")), [`* @${site.repo.owner}`]);
});

test("every vertical's CODEOWNERS line has every Superadmin plus its Head and Deputies", () => {
  for (const v of Object.keys(roles.vertical_heads)) {
    const line = lines.find((l) => l.startsWith(`content/verticals/${v}/** `));
    assert.ok(line, `no CODEOWNERS line for ${v}`);
    const owners = new Set(line.split(/\s+/).slice(1).map((o) => o.toLowerCase()));
    for (const u of [...roles.superadmins, ...(roles.vertical_heads[v] || []), ...(roles.deputies[v] || [])]) {
      assert.ok(owners.has(`@${u.toLowerCase()}`), `@${u} missing from ${v}`);
    }
  }
});
