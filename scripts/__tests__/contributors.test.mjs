import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { kindOfPath, renderReadme, TYPES } from "../contributors.mjs";
import { shouldDeployApp } from "../lib/affected-apps.mjs";

// Owner decision 2026-12-12: the README shows every contributor (all-contributors table, refreshed daily
// by .github/workflows/contributors.yml), and the repository has the usual community files.
const root = path.resolve(import.meta.dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const rc = JSON.parse(read(".all-contributorsrc"));

test("the_readme_shows_every_contributor_in_the_list", () => {
  assert.equal(renderReadme(read("README.md"), rc), read("README.md"), "README is stale: run node scripts/contributors.mjs");
  assert.ok(rc.contributors.length >= 18);
  const logins = rc.contributors.map((c) => c.login.toLowerCase());
  assert.equal(new Set(logins).size, logins.length, "nobody is listed twice");
  for (const c of rc.contributors) {
    assert.ok(c.contributions.length > 0, `${c.login} has a kind of work`);
    for (const k of c.contributions) assert.ok(TYPES[k], `${c.login}: unknown kind "${k}"`);
    assert.doesNotMatch(c.login, /\[bot\]$/i, "bots are not contributors");
    assert.equal(c.profile, `https://github.com/${c.login}`);
  }
});

test("the_contributors_list_refreshes_every_day", () => {
  const wf = read(".github/workflows/contributors.yml");
  assert.match(wf, /cron: "30 3 \* \* \*"/, "daily at 09:00 IST");
  assert.match(wf, /node scripts\/contributors\.mjs --refresh/);
  assert.match(wf, /fetch-depth: 0/, "kinds of work need the full history");
  assert.match(wf, /git commit -m "docs: update the contributors list"/, "passes the commit policy");
  assert.doesNotMatch(wf, /git push[^\n]*\bmain\b/, "never pushes to main; it opens a pull request");
});

// Owner decision 2026-12-14: no daily approval for the bot. It merges its own pull request only when the
// change is exactly .all-contributorsrc and README.md and the contributors checks pass; anything else waits.
test("the_contributors_update_merges_itself_only_when_it_touches_just_the_list", () => {
  const wf = read(".github/workflows/contributors.yml");
  const step = wf.slice(wf.indexOf("Merge the update when it is only the contributors list"));
  assert.ok(step.length > 100, "the auto-merge step exists");
  assert.match(wf, /\n    environment: contributors\r?\n/, "the admin token comes from the main-only contributors environment");
  assert.match(step, /GH_TOKEN: \$\{\{ secrets\.CONTRIBUTORS_TOKEN \}\}/, "merges with the admin token, never GITHUB_TOKEN");
  assert.match(step, /\[ "\$changed" != "\.all-contributorsrc README\.md " \]/, "merges only when exactly those two files change");
  assert.match(step, /node scripts\/contributors\.mjs --check/);
  assert.match(step, /node --test scripts\/__tests__\/contributors\.test\.mjs/);
  const checks = step.indexOf("--check"), merge = step.indexOf("gh pr merge");
  assert.ok(checks > 0 && merge > checks, "checks run before the merge");
  assert.match(step, /gh pr merge "\$branch" --rebase --admin --delete-branch/, "rebase merge only");
  assert.equal((wf.match(/gh pr merge/g) || []).length, 1, "no other step merges");
  const check = wf.indexOf("Check the contributors token still has admin rights");
  assert.ok(check > 0 && check < wf.indexOf("Refresh the contributors list"), "an expired or weak token fails the run before any work");
  assert.match(wf, /CONTRIBUTORS_TOKEN is invalid or expired/);
});

test("each_changed_file_counts_as_the_right_kind_of_work", () => {
  assert.equal(kindOfPath("content/verticals/ai-ml/posts/x.md"), "content");
  assert.equal(kindOfPath("apps/main-portal/public/uploads/a.png"), "content");
  assert.equal(kindOfPath("apps/cms-studio/src/lib/github.ts"), "code");
  assert.equal(kindOfPath("apps/cms-studio/src/lib/__tests__/math.test.ts"), "test");
  assert.equal(kindOfPath("packages/scrapbook-ui/tests/regressions.test.ts"), "test");
  assert.equal(kindOfPath("packages/scrapbook-ui/styles/people.css"), "design");
  assert.equal(kindOfPath("docs/testing/report.md"), "doc");
  assert.equal(kindOfPath("README.md"), "doc");
  assert.equal(kindOfPath(".github/workflows/content-ci.yml"), "infra");
  assert.equal(kindOfPath("pnpm-lock.yaml"), null);
});

test("the_repository_has_the_community_files_and_the_readme_links_them", () => {
  for (const f of ["LICENSE", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", ".github/PULL_REQUEST_TEMPLATE.md", ".github/ISSUE_TEMPLATE/bug_report.yml", ".github/ISSUE_TEMPLATE/feature_request.yml", ".github/ISSUE_TEMPLATE/config.yml"]) {
    assert.ok(fs.existsSync(path.join(root, f)), `${f} exists`);
  }
  const readme = read("README.md");
  assert.match(read("LICENSE"), /^MIT License\r?\n\r?\nCopyright \(c\) \d{4} SSN Coding Club and contributors/, "MIT, held by the club and its contributors (owner decision 2026-12-12)");
  for (const f of ["LICENSE", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md"]) assert.match(readme, new RegExp(`\\]\\(${f}\\)`), `README links ${f}`);
});

test("contributing_states_the_same_rules_ci_enforces", () => {
  const guide = read("CONTRIBUTING.md");
  const tags = read("scripts/verify-commit.mjs").match(/const ALLOWED_TAGS = \[([^\]]+)\]/)[1].match(/"([^"]+)"/g).map((t) => t.slice(1, -1));
  for (const t of tags) assert.match(guide, new RegExp(`\`${t}\``), `CONTRIBUTING lists the commit tag ${t}`);
  const node = read(".github/workflows/content-ci.yml").match(/node-version: (\d+)/)[1];
  assert.match(guide, new RegExp(`Node ${node}\\b`), "CONTRIBUTING names CI's Node version");
  const pnpm = JSON.parse(read("package.json")).packageManager.match(/pnpm@(\d+)/)[1];
  assert.match(guide, new RegExp(`pnpm ${pnpm}\\b`), "CONTRIBUTING names the pinned pnpm version");
  const maxImage = read("apps/cms-studio/src/lib/github.ts").match(/MAX_IMAGE_BYTES = (\d+) \* 1024 \* 1024/)[1];
  assert.match(guide, new RegExp(`up to ${maxImage} MB`), "CONTRIBUTING names the Studio's image limit");
});

test("community_files_and_the_contributors_list_never_redeploy_a_site", () => {
  const files = [".all-contributorsrc", "README.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", ".github/workflows/contributors.yml", "scripts/contributors.mjs"];
  for (const app of ["main-portal", "cms-studio", "ai-ml-portal"]) assert.equal(shouldDeployApp(app, files).build, false, app);
});

// Owner decision 2026-12-12: "dont use emoji be professional". Plain text labels only.
test("the_readme_and_community_files_never_use_emoji", () => {
  const files = ["README.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", ".all-contributorsrc", "scripts/contributors.mjs", ".github/PULL_REQUEST_TEMPLATE.md", ...fs.readdirSync(path.join(root, ".github/ISSUE_TEMPLATE")).map((f) => `.github/ISSUE_TEMPLATE/${f}`)];
  for (const f of files) {
    const found = read(f).match(/\p{Extended_Pictographic}/gu);
    assert.equal(found, null, `${f} has emoji: ${found?.join(" ")}`);
  }
  assert.match(read("README.md"), /<sub>Code · Writing · Docs · Tests/, "kinds of work are written out in words");
});
