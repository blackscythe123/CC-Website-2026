// validate-content.mjs: roles.json shape, portals.json entries, stray markdown, and vertical-list agreement
// with the shared schema and the deploy-detection lists.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { TRACK_VERTICALS } from "../../packages/content-schema/src/tracks.mjs";
import { validateRolesJson } from "../../packages/content-schema/src/roles.mjs";
import { DEPLOYABLE_APPS, VERTICAL_PORTAL_MAP } from "../lib/affected-apps.mjs";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");
const script = path.join(repoRoot, "scripts", "validate-content.mjs");
const run = (cwd) => {
  const r = spawnSync(process.execPath, [script], { cwd, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

/** A throwaway copy of the repo's content plus stub apps/<x>/package.json files. */
function makeRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-gov-"));
  fs.cpSync(path.join(repoRoot, "content"), path.join(tmp, "content"), { recursive: true });
  fs.copyFileSync(path.join(repoRoot, "giscus.json"), path.join(tmp, "giscus.json"));
  for (const app of fs.readdirSync(path.join(repoRoot, "apps"))) {
    fs.mkdirSync(path.join(tmp, "apps", app), { recursive: true });
    fs.writeFileSync(path.join(tmp, "apps", app, "package.json"), "{}");
  }
  return tmp;
}

test("validate-content: roles.json shape, portals.json entries and stray markdown", () => {
  assert.equal(run(repoRoot).status, 0, run(repoRoot).out);
  const tmp = makeRepo();
  try {
    assert.equal(run(tmp).status, 0, run(tmp).out);

    const rolesFile = path.join(tmp, "content", "club", "roles.json");
    const roles = JSON.parse(fs.readFileSync(rolesFile, "utf8"));
    const withRoles = (mutate) => {
      const copy = structuredClone(roles);
      mutate(copy);
      fs.writeFileSync(rolesFile, JSON.stringify(copy));
      return run(tmp);
    };
    assert.match(withRoles((r) => { r.superadmins = ["not a login!"]; }).out, /invalid GitHub username/);
    assert.match(withRoles((r) => { r.vertical_heads["web-dev"] = ["someone"]; }).out, /unknown vertical "web-dev"/);
    assert.match(withRoles((r) => { r.deputies["full-stack"] = "someone"; }).out, /deputies\.full-stack must be an array/);
    assert.match(withRoles((r) => { r.section_editors = { "full-stack": { bogus: ["someone"] } }; }).out, /unknown section type "bogus"/);
    assert.match(withRoles((r) => { r.pr_heads = [42]; }).out, /pr_heads has an invalid GitHub username/);
    // Owner decision 2026-12-01: a Head can grant "people" (their team on the club People page).
    assert.doesNotMatch(withRoles((r) => { r.section_editors = { "full-stack": { people: ["someone"] } }; }).out, /unknown section type/);
    fs.writeFileSync(rolesFile, JSON.stringify(roles));
    assert.equal(run(tmp).status, 0, run(tmp).out);

    const portalsFile = path.join(tmp, "content", "club", "portals.json");
    const portals = JSON.parse(fs.readFileSync(portalsFile, "utf8"));
    const withPortals = (mutate) => {
      const copy = structuredClone(portals);
      mutate(copy);
      fs.writeFileSync(portalsFile, JSON.stringify(copy));
      return run(tmp);
    };
    assert.match(withPortals((p) => { delete p[1].domain; }).out, /missing a non-empty "domain"/);
    assert.match(withPortals((p) => { p[1].appDir = "apps/does-not-exist"; }).out, /appDir "apps\/does-not-exist" does not exist/);
    assert.match(withPortals((p) => { delete p[1].appDir; }).out, /vertical portal but has no "appDir"/);
    assert.match(withPortals((p) => { p[1].vertical = "web-dev"; }).out, /unknown vertical "web-dev"/);
    fs.writeFileSync(portalsFile, JSON.stringify(portals));

    // Markdown outside posts/ and the known section folders is never published.
    const stray = path.join(tmp, "content", "verticals", "full-stack", "notes");
    fs.mkdirSync(stray, { recursive: true });
    fs.writeFileSync(path.join(stray, "zz-stray.md"), '---\ntitle: "ZZ stray"\ndate: "2026-01-01"\nauthor: "Test"\n---\n\nbody\n');
    const result = run(tmp);
    assert.notEqual(result.status, 0);
    assert.match(result.out, /zz-stray\.md/);
    assert.match(result.out, /Markdown is not allowed here/);
    fs.rmSync(stray, { recursive: true });
    assert.equal(run(tmp).status, 0, run(tmp).out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("validateRolesJson: accepts the real roles.json, rejects a second Head", () => {
  const roles = JSON.parse(fs.readFileSync(path.join(repoRoot, "content", "club", "roles.json"), "utf8"));
  assert.deepEqual(validateRolesJson(roles), []);
  roles.vertical_heads["full-stack"] = ["a", "b"];
  assert.match(validateRolesJson(roles).join("\n"), /exactly one Head/);
});

test("vertical lists agree: validate-content, deploy detection and the shared schema", () => {
  // validate-content derives its list from the shared schema instead of keeping its own copy.
  const src = fs.readFileSync(script, "utf8");
  assert.match(src, /import \{[^}]*\bTRACK_VERTICALS\b[^}]*\} from "\.\.\/packages\/content-schema\/src\/tracks\.mjs"/);
  assert.match(src, /VALID_VERTICALS = \[\.\.\.TRACK_VERTICALS, "club"\]/);
  for (const v of TRACK_VERTICALS) assert.doesNotMatch(src, new RegExp(`"${v}"`), `${v} is hardcoded in validate-content.mjs`);

  // scripts/lib/affected-apps.mjs: one portal per vertical, and every portal is deployable.
  assert.deepEqual([...Object.values(VERTICAL_PORTAL_MAP)].sort(), [...TRACK_VERTICALS].sort());
  for (const app of Object.keys(VERTICAL_PORTAL_MAP)) assert.ok(DEPLOYABLE_APPS.includes(app), `${app} missing from DEPLOYABLE_APPS`);
  assert.deepEqual(DEPLOYABLE_APPS.filter((a) => !(a in VERTICAL_PORTAL_MAP)).sort(), ["cms-studio", "main-portal"]);

  // portals.json agrees with both.
  const portals = JSON.parse(fs.readFileSync(path.join(repoRoot, "content", "club", "portals.json"), "utf8"));
  for (const [app, vertical] of Object.entries(VERTICAL_PORTAL_MAP)) {
    const p = portals.find((x) => x.vertical === vertical);
    assert.equal(p?.appDir, `apps/${app}`, `portals.json entry for ${vertical}`);
  }

  // The CMS keeps its own copy (apps/ cannot be imported here); read-only check that it has not drifted.
  const roles = fs.readFileSync(path.join(repoRoot, "apps", "cms-studio", "src", "lib", "roles.ts"), "utf8");
  const block = roles.match(/ALL_VERTICAL_SLUGS\s*=\s*\[([^\]]*)\]/);
  assert.ok(block, "ALL_VERTICAL_SLUGS found in cms-studio roles.ts");
  const cmsList = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cmsList, [...TRACK_VERTICALS]);
});
