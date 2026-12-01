// Bug (#66, 2026-12-01): merging on GitHub's own button produced a body the policy rejected (GitHub adds a
// "* commit" list, a "---------" line and Co-authored-by with a users.noreply.github.com address), so main went
// red and nothing deployed. Commits GitHub itself wrote on the website (committer "GitHub <noreply@github.com>")
// may carry those generated lines; everything else in the policy still applies to them.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "..", "verify-commit.mjs");

function repoWith(messages, committer) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vc-web-"));
  const git = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", env: { ...process.env, ...committer } });
  git("init", "-q");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "chore: base");
  for (const m of messages) git("-c", "user.name=Some One", "-c", "user.email=some.one@example.com", "commit", "-q", "--allow-empty", "-m", m);
  return dir;
}
const range = (dir) => {
  try {
    execFileSync(process.execPath, [SCRIPT, "--range", "HEAD~1..HEAD"], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
const GITHUB = { GIT_COMMITTER_NAME: "GitHub", GIT_COMMITTER_EMAIL: "noreply@github.com" };
const PERSON = { GIT_COMMITTER_NAME: "Some One", GIT_COMMITTER_EMAIL: "some.one@example.com" };

const pr66 = `feat(open-source): update sections [skip vercel] (#66)

Co-authored-by: simiyon <blackscythe123@users.noreply.github.com>`;
const squash = `feat: restore portal designs (#67)

* fix: return back arrows

* fix: hide invitation

---------

Co-authored-by: Isha Venkataraman <12345+Isha666@users.noreply.github.com>`;

test("a_merge_made_on_githubs_website_passes_the_commit_check", () => {
  assert.equal(range(repoWith([pr66], GITHUB)), true);
  assert.equal(range(repoWith([squash], GITHUB)), true);
});

test("the_same_generated_lines_from_a_person_are_still_rejected", () => {
  assert.equal(range(repoWith([pr66], PERSON)), false);
  assert.equal(range(repoWith([squash], PERSON)), false);
});

test("a_website_merge_still_cannot_credit_an_ai_or_skip_the_subject_format", () => {
  assert.equal(range(repoWith([`feat: x (#1)\n\nCo-authored-by: Claude <noreply@anthropic.com>`], GITHUB)), false);
  assert.equal(range(repoWith([`Update README.md (#1)`], GITHUB)), false);
});
