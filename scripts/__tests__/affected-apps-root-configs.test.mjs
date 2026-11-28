import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { shouldDeployApp, DEPLOYABLE_APPS, ROOT_CONFIGS } from "../lib/affected-apps.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "affected-root-"));
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test("root files that change every build redeploy every app", () => {
  for (const f of [".npmrc", ".nvmrc", "eslint.config.mjs", "tsconfig.base.json", "tsconfig.json", "pnpm-lock.yaml"]) {
    assert.ok(ROOT_CONFIGS.includes(f), `${f} missing from ROOT_CONFIGS`);
    for (const app of DEPLOYABLE_APPS) {
      assert.equal(shouldDeployApp(app, [f], { repoRoot: root }).build, true, `${f} should deploy ${app}`);
    }
  }
});

test("every existing root config file is listed, so none is silently ignored", () => {
  const repoRoot = path.resolve(import.meta.dirname, "..", "..");
  for (const f of ["eslint.config.mjs", "tsconfig.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "package.json"]) {
    if (fs.existsSync(path.join(repoRoot, f))) assert.ok(ROOT_CONFIGS.includes(f), f);
  }
});
