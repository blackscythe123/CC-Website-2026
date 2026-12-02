# Public-domain migration and visitor-facing content

The public site and CMS are separate applications. Public pages must not advertise CMS Studio, admin buttons or publishing instructions. Legacy `/admin` redirects on the main portal are intentionally retained for existing staff bookmarks; they are not rendered as visitor links. Public contribution/achievement forms and GitHub discussion sign-in are intentional visitor actions.

## Source of truth

- `content/club/portals.json`: production host for the main site and all eight verticals. Sticky-note links, portal back arrows, cross-portal articles, CMS public preview links, canonical URLs, robots and sitemaps derive from it.
- `content/club/site.json`: CMS origin and Git repository settings. The main site's legacy admin redirects use `cmsUrl`; upload rewrites use the repository settings, not a deployment host.
- `giscus.json`: explicit permitted public origins. Update alongside the registry. A regression test fails if a registered portal origin is missing. Keep old origins during any intentional transition, then remove them when retired.
- Same-portal pages and section anchors use relative paths. External editorial links (GitHub, YouTube, Collabicx, Google Forms) are independent of the club's domain move.
- App `portal.config.json` domain fields are legacy identity metadata; runtime public URLs use the registry, not these fields.
- CMS `NEXT_PUBLIC_MAIN_PORTAL_URL`, if deliberately configured, overrides the registry for main-site previews. Remove an obsolete override or update it at cutover; the default now comes directly from the registry.

## Before switching traffic

1. Confirm the final hostname for each of the nine public apps, and for CMS if it is moving. This assumes separate portal origins; consolidating apps onto one hostname with path prefixes requires an additional routing design.
2. Create or transfer the corresponding projects into the intended Vercel account, add their new domains, configure DNS using the records Vercel provides, and wait for domain verification and valid TLS. Retain existing deployments during the transition. Update the repository VERCEL_SCOPE variable and the protected vercel-production environment’s VERCEL_TOKEN for the new account. The deployment workflow links projects named cc-<app>; keep those project names or handle a project-name mapping in separate deployment work. Changing only public hostnames does not transfer hosting credentials or projects.
3. Update the registry, `site.json` if CMS moves, and comment origins together. Rebuild/redeploy all affected apps. These settings are build-time inputs; DNS alone does not update them.
4. If CMS moves, update the GitHub OAuth application's homepage and authorization callback to the new CMS origin with `/api/callback`. OAuth secrets stay server-side. Test a real authorized login/logout in the new origin; existing sessions may need a fresh sign-in.
5. Test GitHub comment sign-in, its return to the correct post/track/Q&A anchor, and `/api/comments-theme` from the new origin. Never broaden origins to `*` as a migration shortcut.
6. Decide whether old-host URLs should remain working aliases or permanently redirect. Avoid old→new→old loops. Preserve paths, query strings and fragments where applicable, and verify article links and media.
7. Run `pnpm --filter @coding-club/scrapbook-ui test`, `node --test scripts/__tests__/*.test.mjs`, `pnpm --filter cms-studio test` and `pnpm -r build`.
8. Run `node scripts/audit-public-endpoints.mjs` after deployment and again after DNS cutover. It is read-only, checks all registry hosts, sitemaps, linked pages, robots, comment-theme and leaderboard routes, verifies legacy vertical redirects, and rejects public management links. An unpublished leaderboard's JSON `null`/404 response is intentional.
9. Browser-check sticky-note departures, every portal's back arrow, section navigation, direct article/track links, refresh restoration, and phone layouts. Test in a fresh browser session to avoid previously cached permanent redirects.

## Audit completed 2026-12-02

- Found and removed the public blog page's “Write a Post (/admin)” button and its unused CMS URL helper.
- Removed the main-site Vercel fallback and replaced all nine duplicate CMS preview-domain constants with registry lookups.
- Simulated a completely replaced domain registry: public links, back destination, SEO origins, article canonical URLs, CMS preview links and legacy redirects follow the new domains without component edits.
- Checked 91 deployed public URLs plus 11 image-delivery probes across all nine sites: no unexpected route/media failures. Current production `/blog` still has the old button until this change is deployed.
- Scanned 46 generated public HTML pages: no management controls remain. All 11 app builds compiled and completed static generation, with an agent-only Next.js upgrade notice on local invocations; the required GitHub build check remains the release gate.
- Scanned public source rendering paths (main, eight portals, template and shared UI/render packages). Regression checks protect against reintroducing management links or hand-typed deployment domains.

New-domain DNS, TLS, OAuth login and authenticated comments cannot be certified before the actual hostnames are configured and deployed. No domains, OAuth application settings or production origins were changed by this audit. Agent-run local builds emit a Next.js security-upgrade notice. Dependency upgrades belong to a separate change; use the required Validate Content & Build Apps CI result as the release-build evidence. Node 24 runs the script tests without extra TypeScript flags.
