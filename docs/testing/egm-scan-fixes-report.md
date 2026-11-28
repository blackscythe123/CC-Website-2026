# Report: project-wide EGM scan and fixes (2026-11-28)

Four EGM reviewers scanned the project in four areas:
- CMS Studio;
- the vertical portals and shared packages;
- the main site;
- CI, scripts and content.

None of the findings was critical or exploitable. Every confirmed finding was fixed on `fix/egm-scan` and guarded by a test or lint (owner rule: every bug and decision gets an automated guard).

A follow-up EGM review of the fixes found one regression: the new cross-site guard blocked sign-out. It was fixed, with a test and a lint.

## Suites (all green)

| Suite | Result |
|---|---|
| CMS vitest | 467 / 467 (was 432) |
| Script tests | 85 / 85 (was 46) |
| Shared UI tests | 12 / 12 (was 9) |
| Content validation | pass |
| Build of all 11 apps | pass |

## What was fixed (guarding test in brackets)

**CMS Studio**
- A 409 for running or failed checks no longer shows as "article changed": stale-head 409s carry `code: "stale"` (`scanFixes`, `apiClient.test`).
- When GitHub answers 422 and main didn't move, it is reported as GitHub refusing the update, not as a conflict (`scanFixes`).
- GitHub fan-out is limited to 6 concurrent calls (`concurrency.test`).
- The track editor counts every placed blog instead of stopping at 300 (`placedCounts.test`).
- Bad JSON or non-text fields return 400 (`scanFixes`).
- Stale roles are served for at most 10 minutes while GitHub is down (`rolesStaleness.test`).
- A failed GitHub invite is reported honestly (`scanFixes`).
- Branches are deleted when a later step fails (`scanFixes`).
- The user lookup is rate-limited per user, not per IP, since the IP can be spoofed (`rateLimit.test`).
- `x-forwarded-host` lists are handled (`governance-server.test`).
- Role-request notes can't inject metadata (`scanFixes`).
- A section-access change that alters nothing writes nothing (`scanFixes`).
- Cross-site cookie writes get a clear 403 (`crossSite.test`). Sign-out is exempt (`crossSite.test`), and every Studio write sends JSON (`clientWrites.test`).
- CODEOWNERS keeps Superadmins on every vertical line (`codeowners.test`, `scripts/__tests__/codeowners.test.mjs`).

**Main site**
- The terminal only offers sections that exist, so it no longer leads to 404 routes (`main-portal.test`).
- `/people` has an empty state.
- No hardcoded vertical counts (lint).
- `/blog` has a pluralised count, an honest "Browse by vertical" label and an empty state.
- Links within a post no longer open new tabs.
- Posts with unsafe slugs are skipped.
- The nav highlights Blogs on blog pages.
- The dead hidden markup is removed.
- SEO: `metadataBase`, a title template, page titles, Open Graph for posts, `sitemap.xml` and `robots.txt` (`main-portal-seo.test`).
- Leadership cards show the name from the People entry, falling back to `@login`.

**Portals and shared packages**
- Arriving via the sticky note no longer causes a server/client mismatch.
- A malformed post is skipped instead of breaking the build; tags are coerced to text; posts with the same date are sorted by slug. All copies are identical (`portal-libs.test`).
- Track heading IDs can't collide.
- `aria-current` is set only on the home route.
- Resizing no longer resets the resource page.
- The template portal matches the real portals.
- The leaderboard route logs every fallback (`leaderboard-route.test`).

**CI, scripts and content**
- Deploy hardening (`workflow-lint.test`):
  - the Vercel CLI is pinned to 68.0.0;
  - the deploy token goes only to the link, pull and deploy steps, so `vercel build` runs without it;
  - jobs declare their permissions;
  - CI installs from the frozen lockfile.
- `fixup!` and `squash!` commits are rejected in CI, and reverts must be real (`verify-commit-range.test`).
- The repurpose script uses the real domains, takes the vertical from the file path, and writes safe YAML (`repurpose-post.test`).
- `roles.json`, `portals.json` and `site.json` are validated. Stray markdown is rejected, and the vertical list comes from one source (`validate-content-governance.test`).
- Changes to root config files trigger redeploys (`affected-apps-root-configs.test`).
- The repo name and CMS URL live only in `content/club/site.json` (`single-source-config.test`).

## Browser checks (Playwright Chromium, local production builds)

| Leg | Evidence |
|---|---|
| Main home terminal lists only existing sections; dead markup gone; title set | Rendered |
| `/blog` count and "Browse by vertical" | Rendered |
| `robots.txt` and `sitemap.xml` use the real domain | Fetched |
| CP opened with `?from=sticky-note`: sections render with no hydration errors. The only console errors are the existing missing favicon. | Rendered |
| On the portal tracks page, `aria-current` is set on "tracks" only | Rendered |
| CMS with a real session: Sections loads. A same-origin JSON write reaches the route (400 for an invalid type). A text/plain write is refused with the 403 message. | Rendered |
| Sign out through the account menu: the logout POST returns 200, the session cookie is cleared, and you land on the Studio home | Rendered |

## Not verified here

- The new deploy steps, including `vercel build` without the token, run only in GitHub Actions, so the first deploy after the merge proves them. If they fail, the current live version stays up.
- The portals and main site still have no favicon. This predates the scan and was not part of it.
