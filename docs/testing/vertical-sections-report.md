# Test report: CMS-managed portal sections and dummy-data removal

Date: 2026-11-28. Design: `docs/designs/vertical-sections.md` (v1.1). Branch: `feat/vertical-sections`.

Evidence levels:
- **Rendered**: seen in a real browser, engine named.
- **GitHub-confirmed**: the branch, PR or file was read back from GitHub.
- **Automated**: covered by a test suite (CMS integration tests run the real API routes against an in-memory GitHub).
- **Pending**: not verified yet, with the reason.

## Automated suites (all green on the branch)

| Suite | Result |
|---|---|
| CMS vitest (unit + integration) | 432 / 432 |
| Script tests (`node --test scripts/__tests__/*.test.mjs`) | 46 / 46 |
| Shared UI tests (`packages/scrapbook-ui`, now also run in CI) | 9 / 9 |
| Content validation (`pnpm run test:content`) | pass |
| Build of all 11 apps (each app built separately; see note) | pass |

Note: locally, Next.js 16.4.4 aborts a build once with a "known security vulnerability" notice and continues on retry, so the apps were built one by one with retries. It is not a code error. An upgrade is recommended separately.

Guards were mutation-checked. Disabling each of these makes a test fail:
- the contributor permission check;
- the publisher's live permission;
- the server-side schema re-validation;
- the stale-change guard;
- the one-section-file rule.

## Dummy data removed

| Leg | Evidence |
|---|---|
| No fake projects, events, leaderboard, Hall of Fame, people, Leadership cards or sample posts on any page checked | Rendered (Obscura): CP, Full Stack, main home, `/people`, `/events`, `/projects`, `/verticals/full-stack`, `/verticals/ai-ml`. None of the old fake markers (names, pravatar, "APRIL 2026", "AI/ML Lead") appear. |
| Shared UI ships no sample content, and `src/data` can't come back | Automated (`no sample content ships in the shared UI package`) |
| Leadership card shows the real Head and Deputies, or "Head to be announced" | Rendered (Playwright Chromium): Full Stack shows @avgeeky and its Deputies; AI/ML shows "Head to be announced." |
| People page shows real people from `content/club/people/` (GitHub photos for now) | Rendered (Obscura) |

## Portals follow `sections.json`

| Leg | Evidence |
|---|---|
| CP shows blogs, resources and roadmap; the nav matches; no leaderboard | Rendered (Obscura + Playwright Chromium) |
| Full Stack (no `sections.json`) shows blogs only | Rendered (Obscura + Playwright Chromium) |
| CP Resources render the real links from `resources/*.md` with their real levels | Rendered (Playwright Chromium, screenshot reviewed) |
| No nav link points to a missing section, on the main site or the portals | Rendered (Playwright Chromium). **Bug found** on the main site (projects/events links with no section), fixed, and guarded by `scripts/__tests__/main-nav.test.mjs`. |
| Main home in Obscura says "couldn't load" | Obscura gap (no WebGL for the 3D roadmap); loads in Chromium |
| Leaderboard route returns 404 when there is no leaderboard and the page falls back to its built copy | Reachable (curl 404 on CP). The live swap with real data is **pending**: no vertical has a leaderboard on `main` yet. |
| A leaderboard-only change redeploys nothing; other section files redeploy their portal and the main site | Automated |

## CMS Sections screen

| Leg | Evidence |
|---|---|
| Superadmin sees every scope, the "Shown on the portal" toggles, access panels, PR Heads and the editors | Rendered (Playwright Chromium, local CMS with a real GitHub session) |
| A bad link (`javascript:`) is blocked in the form with the schema's message; nothing is written | Rendered + GitHub-confirmed (no branch was created) |
| Save opens a one-file request on `section/full-stack/events-…` | Rendered + GitHub-confirmed (test PRs #44, #45) |
| CI refuses the request on today's `main` (old validator treats it as a blog) | GitHub-confirmed ("author: Required"). Expected until this branch merges, and it shows the CI gate blocks publishing. |
| The new request appears immediately, and disappears immediately after Withdraw | Rendered. **Bug found** (GitHub's list lags), fixed, and guarded by `components/sections/reconcile.test.ts`. |
| Withdraw closes the request with a comment and deletes its branch | GitHub-confirmed (#44, #45 closed; no `section/` branches left) |
| Publish merges with `Section-edited-by` after all checks | Automated (integration). Not clicked live: it would change the live site, and CI can't pass on `main` until this merges. |
| Grants: only the Head or a Superadmin, only to that vertical's Members/Deputies; revoking blocks open requests; PR Heads edit all People | Automated (integration). Not done in the browser to avoid changing the live `roles.json`. |
| Extra files, outsiders' commits, stale versions, red CI and invalid pushed content all block publishing | Automated (integration, mutation-checked) |

## EGM code review (before push) and fixes

| Finding | Fix | Guard |
|---|---|---|
| **Blocker, older than this branch.** A file starting `---js` made the frontmatter parser run JavaScript. That happened in the CMS server (which holds the publish tokens) and in every portal build, for articles as well as sections. | Every parse goes through `safeMatter` (`packages/content-schema/src/frontmatter.mjs`), which accepts only plain `---` YAML. | `scripts/__tests__/frontmatter.test.mjs`: the never-executes test, plus a lint that fails if any source file calls gray-matter directly |
| Publishing trusted commit authors, which anyone with push access can forge. On real GitHub they may also not resolve, which would have refused every publish. | The Studio signs the exact branch and commit it creates (an HMAC with a server-only key, kept in the PR description). Publish requires exactly one commit and a valid signature, and checks the requester's current permission. | integration: `anything pushed after the Studio's commit blocks publishing…`, `a seal copied into another request's description…` (mutation-checked) |
| Section access survived removal from a vertical and came back on rejoining | Every roles write removes access for anyone no longer a Member or Deputy of that vertical | unit: `section access is pruned when someone leaves the vertical…` |
| A skipped site check counted as passed | Section publishes need a real success | integration: `a skipped site check is not enough…` |
| Odd input caused 500s: field names with newlines, a non-text body, prototype names like `constructor`, two images for one field | Refused with a 400; the registry has no prototype | integration: `odd input is refused with a 400…`; unit: `prototype names are never sections…` |
| Uploads with leaderboards or resources, or images that aren't real or aren't used | Uploads are allowed only with events and people; at publish each must be a real image of at most 3 MB that the item uses | unit: `uploads are only allowed with events and people` |
| A broken JSON file on `main` gave a 500 in the editor | Returns a clear 409 | (code only) |

Not changed: the editor loads at most 200 items per section, which is ample for a club.

## Pending after the merge

- Publish one real section change through the Studio (for example, a first event) and see it on the portal after the deploy.
- Create a leaderboard and confirm the live update (about 5 minutes) with no redeploy.

## Data hygiene

Test PRs #44 and #45 were titled "zz-test…", withdrawn through the new UI, and their branches deleted (confirmed with `gh`). The local session file and screenshots were deleted. `roles.json` on `main` was not changed.
