import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "verify-commit.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "verify-range-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const git = (args) =>
  execFileSync("git", ["-C", tmp, "-c", "user.name=T", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" });

git(["init", "-q"]);
fs.writeFileSync(path.join(tmp, "a.txt"), "0");
git(["add", "."]);
git(["commit", "-q", "-m", "chore: base"]);
const base = git(["rev-parse", "HEAD"]).trim();

let n = 0;
/** Commit `message` on top of base and run `--range base..HEAD` in the temp repo. */
function range(message) {
  git(["reset", "-q", "--hard", base]);
  fs.writeFileSync(path.join(tmp, "a.txt"), String(++n));
  git(["add", "."]);
  const f = path.join(tmp, "..", `msg-${process.pid}-${n}.txt`);
  fs.writeFileSync(f, message);
  git(["commit", "-q", "-F", f]);
  fs.rmSync(f);
  const r = spawnSync(process.execPath, [SCRIPT, "--range", `${base}..HEAD`], { cwd: tmp, encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout + r.stderr };
}

test("range mode rejects fixup! and squash! subjects", () => {
  assert.equal(range("fixup! feat: something").ok, false);
  assert.equal(range("squash! feat: something").ok, false);
});

test("range mode rejects a fake Revert subject that breaks the rules", () => {
  const r = range('Revert "whatever" and a very long free text subject\n\nAI was here Co-authored-by: Claude <c@anthropic.com>');
  assert.equal(r.ok, false);
});

test("range mode accepts a genuine git revert", () => {
  const r = range('Revert "feat: add thing"\n\nThis reverts commit 0123456789abcdef0123456789abcdef01234567.');
  assert.equal(r.ok, true, r.out);
});

test("range mode still accepts normal commits", () => {
  assert.equal(range("feat: add a thing").ok, true);
});
