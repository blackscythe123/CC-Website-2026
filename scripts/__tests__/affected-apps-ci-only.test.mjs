// Decision 2026-12-01: the roles.json validator in packages/content-schema is only used by CI, so changing it
// must not redeploy every site (it used to cost ~10 deploys). This test keeps that claim true.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CI_ONLY_PACKAGE_FILES, DEPLOYABLE_APPS, shouldDeployApp } from "../lib/affected-apps.mjs";

const repo = path.resolve(import.meta.dirname, "..", "..");

function sourceFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", ".vercel", "dist", "public"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(m?[jt]sx?|mts)$/.test(e.name)) out.push(p);
  }
  return out;
}

test("a_change_to_a_ci_only_package_file_redeploys_nothing", () => {
  for (const f of CI_ONLY_PACKAGE_FILES) {
    for (const app of DEPLOYABLE_APPS) assert.equal(shouldDeployApp(app, [f]).build, false, `${f} would redeploy ${app}`);
  }
  // a neighbouring shared file still redeploys its apps
  assert.equal(shouldDeployApp("cp-portal", ["packages/content-schema/src/sections.mjs"]).build, true);
});

test("no_app_or_package_imports_a_ci_only_package_file", () => {
  const offenders = [];
  for (const root of ["apps", "packages"]) {
    for (const file of sourceFiles(path.join(repo, root))) {
      const rel = path.relative(repo, file).replace(/\\/g, "/");
      if (CI_ONLY_PACKAGE_FILES.includes(rel)) continue;
      const text = fs.readFileSync(file, "utf8");
      if (/content-schema\/roles["']|[./]roles\.m?js["']|from ["']\.\/roles["']/.test(text) && rel.startsWith("packages/content-schema/")) offenders.push(rel);
      if (/@coding-club\/content-schema\/roles["']|content-schema\/src\/roles(\.mjs)?["']/.test(text)) offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, [], "these files import a CI-only package file; remove it from CI_ONLY_PACKAGE_FILES");
});

// Decision 2026-12-01: a shared package's tests folder is never shipped, so changing a test there redeploys nothing
// (it used to redeploy 9 sites). Guarded by checking that no app or package source imports from a tests folder.
test("a_change_to_a_shared_package_test_redeploys_nothing", () => {
  for (const app of DEPLOYABLE_APPS) {
    assert.equal(shouldDeployApp(app, ["packages/scrapbook-ui/tests/vertical-content.test.ts"]).build, false, app);
  }
  assert.equal(shouldDeployApp("cp-portal", ["packages/scrapbook-ui/src/sections-view.ts"]).build, true);
});

test("no_app_or_package_source_imports_from_a_tests_folder", () => {
  const offenders = [];
  for (const root of ["apps", "packages"]) {
    for (const file of sourceFiles(path.join(repo, root))) {
      const rel = path.relative(repo, file).split(path.sep).join("/");
      if (/^packages\/[^/]+\/tests\//.test(rel) || /\.test\.(m?[jt]sx?)$/.test(rel)) continue;
      if (/from\s+["'][^"']*\/tests\/|import\(\s*["'][^"']*\/tests\//.test(fs.readFileSync(file, "utf8"))) offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, []);
});
