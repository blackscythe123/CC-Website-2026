# Design: Vertical Sections as CMS-managed features (and removing all dummy data)

Status: **v1.1, 2026-11-28.** Revised after two EGM reviews (design, readiness/scope) and owner decisions. §11 overrides earlier sections where they differ.
Request (owner): portals show lots of dummy data (leaderboards, events, projects, hall of fame, people, sample posts). Remove all of it. Every kind of portal section must be a real feature a vertical can opt into and manage from the CMS ("not every portal should have a leaderboard; whoever wants it can create it"). Future custom features must also be CMS-manageable, and that rule must be written into CLAUDE.md / AGENTS.md.

Owner decisions (2026-11-28):
- Delete all sample posts and the sample event.
- A vertical's Head (or a Superadmin) manages its sections and can grant per-section edit access to that vertical's Members and Deputies.
- Granted editors' changes **publish directly** after automatic checks (schema + green CI), recorded with their name.
- Fast-changing sections (leaderboard) update **live without a redeploy** (≈5 min delay, read from the public repo).

## 0. Inventory of dummy data (EGM, 2026-11-28)

| Where | Dummy content | Source |
|---|---|---|
| Vertical portals · Projects | 11 invented projects (two say "A sample …") | `packages/scrapbook-ui/src/data/projects.ts`, default prop in `ProjectsIsolated.tsx` |
| Vertical portals · Events | 10 hardcoded Apr–May 2026 events, links `#` | `packages/scrapbook-ui/src/data/events.ts` via `vertical-content.ts` |
| CP / Cyber · Leaderboard | fake names, points, "APRIL 2026", "example coder rankings" | `CommunityExtras.tsx` |
| SSN Hacks · Hall of Fame | 3 invented teams, `pravatar.cc` faces | `CommunityExtras.tsx` |
| CP / AI-ML / Cyber · Resources | real blog cards + real links, but fake difficulty (`i%2`), key named "demo" | `CommunityExtras.tsx` |
| CP / AI-ML · Roadmap | hand-written paths (editorial, not fake) | `RoadmapLab.tsx` |
| Per-vertical tabs | hardcoded list | `community-features.ts` |
| Main · People (home + `/people`) | 90+ invented people, stock photos | `apps/main-portal/src/data/people.ts` |
| Main · Projects, Events (home + pages) | same fake data | re-exports of the above |
| Main · `/verticals/[slug]` Leadership card | fake leads ("AI/ML Lead", `@ssn-coding-club`) | `content/verticals/*/metadata.json` `lead` |
| Main · copy | "8 / 10 verticals", "Nine communities" hardcoded | Landing, Footer (unused), Verticals, blog pages |
| Main · dead components | HeroDesk, EventsSection, ProjectsSection, PeopleSection, AboutSection, VerticalsTabs, Navbar, SearchModal, Footer (not rendered) | `apps/main-portal/src/components` |
| `content/` | 8 sample vertical posts (fictional authors, all 2026-10-10), 1 syndication copy, `content/events/spring-hackathon-2026.md` (example.com), `content/settings/club.json` placeholders | — |

Real today: blogs, dispatches (posts tagged announcement/news), learning tracks, the club launch post, comments, roles.json.

## 1. Concepts

- **Section type**: a kind of portal block with a schema, a renderer and a CMS editor. v1 types: `events`, `projects`, `hall-of-fame`, `leaderboard`, `resources`, `roadmap`. Built-in, always present: `blogs` (and `dispatches`, derived from posts).
- **Section**: a section type turned on for one vertical, with an optional custom title, in an order. A vertical shows only the sections it turned on.
- **Section content**: files under the vertical's folder, edited in the CMS through the usual PR pipeline.

## 2. Files (Git is the database)

```
content/verticals/<v>/
  sections.json                 # which sections are on, order, titles
  events/<slug>.md              # one event per file (frontmatter + markdown body)
  projects/<slug>.md            # one project per file
  hall-of-fame/<slug>.md        # one achievement per file
  leaderboard.json              # boards → entries (live-updated)
  resources.json                # curated links
  tracks/<slug>.json            # existing learning tracks (roadmap source)
```

`sections.json`:
```json
{ "version": 1, "sections": [
  { "type": "events" },
  { "type": "leaderboard", "title": "Contest standings" },
  { "type": "roadmap", "track": "dsa-starter-sheet" }
] }
```
- Order = nav order after the built-in `blogs`. Missing file = blogs only. Unknown keys rejected. Each type at most once (except none in v1).

Item schemas (strict; plain text fields; all validated by one shared module `packages/content-schema/src/sections.mjs`, used by CI, CMS and portals):
- **event** frontmatter: `title`, `date` (YYYY-MM-DD), `endDate?`, `time?`, `venue?`, `kind` (workshop | contest | talk | hackathon | meetup | other), `registrationUrl?` (https), `poster?` (`/uploads/...`), `published: true`; body = description.
- **project**: `title`, `summary` (≤200), `stack[]` (≤12), `features[]` (≤8), `repoUrl?`, `demoUrl?` (https), `image?`, `team[]` (`{ name, github? }`), `status` (active | completed), `date`; body = details.
- **hall-of-fame**: `title`, `achievement`, `date`, `people[]` (`{ name, github? }`), `image?`; body = story.
- **leaderboard.json**: `{ version, boards: [{ id, title, period, unit, status (active|archived), description?, entries: [{ name, github?, score, note? }] }] }`; rank is computed (ties share a rank), never stored; limits 12 boards × 200 entries, ≤100 KB.
- **resources.json**: `{ version, links: [{ id, title, url (https), description?, level? (beginner|intermediate|advanced) }] }`; blogs of the vertical are still listed automatically.
- **roadmap**: `sections.json` names a track; the 3D roadmap draws that track's topics. No separate file.

Images (posters, project shots, hall-of-fame photos) use the existing deferred upload to `apps/main-portal/public/uploads/` on the request's branch.

## 3. Permissions

- `roles.json` gains `section_editors: { "<vertical>": { "<type>": ["login", ...] } }` (normalised, deep-cloned, CODEOWNERS unaffected).
- `canEditSection(user, vertical, type)` = Superadmin, or the vertical's Head, or listed in `section_editors[v][type]` **and** currently a Member or Deputy of that vertical (checked against live roles, so losing the role removes access).
- Turning sections on/off, reordering, granting/revoking editors: **Head or Superadmin only**.
- Granting writes roles.json like the People page does today (atomic, conflict-checked).

## 4. Editing and publishing

- CMS sidebar **Sections**: pick vertical → list of sections (on/off, order, title) → open one to edit its items (forms per type, preview with the real portal component, image upload, local draft).
- Every save opens a request on branch `section/<v>/<type>-<id>`. A section request may change only that vertical's files for **one** section type (plus new upload images); `sections.json` changes are their own request. The classifier, branch/kind binding, complete-listing checks, stale-change guard and expectedHeadSha pinning all apply, as for tracks.
- Who publishes: the Head/Superadmin (existing self-publish) **and granted editors** (owner decision): after schema validation + green CI on the exact version, the server merges with the publish token. Trailer `Published-by: @x (editor|vertical_head|superadmin)`; PR comment.
- Deleting an item = a request that removes its file. Withdraw, edit and the stale-change guard work as for blogs.

## 5. Display and deploy cost

- Portals: nav and home are built from `sections.json`; each enabled section renders its real data; an enabled section with no items shows a clean empty state. Turning a section off removes it from nav and home.
- **Live sections** (leaderboard in v1): the build embeds a snapshot; on load the page fetches the file from `raw.githubusercontent.com` (public repo), validates it with the shared schema and swaps it in. `scripts/lib/affected-apps.mjs` excludes `leaderboard.json` from redeploy triggers. Repo URL lives in one config constant (repo will move to the club org).
- Other sections change rarely and redeploy normally (one deploy of that portal + main portal per published change; Vercel uploads are now one archive per app).

## 6. Main site

- **People**: built from `roles.json` (Superadmins, then each vertical's Head, Deputies, Members) with GitHub avatar + username. No invented people. (Display names can come later from an optional `content/club/people.json`.)
- **Vertical page Leadership card**: the real Head from roles.json; "Head to be announced" when none. The `lead` block is removed from `metadata.json`.
- **Events / Projects**: collected from every vertical's published items (+ optional `content/club/events/*.md` for club-wide events, Superadmin-managed); empty states when none.
- Counts derived from `content/verticals` (8). Dead components deleted.

## 7. Cleanup

Delete: `scrapbook-ui/src/data/projects.ts`, `data/events.ts`, the dummy arrays in `CommunityExtras.tsx`, `pravatar` usage, `main-portal/src/data/people.ts` (+ projects/events re-exports), dead components, `metadata.json` `lead` blocks, the 8 sample posts + syndication copy, `content/events/spring-hackathon-2026.md`, placeholders in `content/settings/club.json`. Update `scrapbook-ui/tests/vertical-content.test.ts`.

## 8. Extending (to be written into CLAUDE.md and AGENTS.md)

Every portal feature must be CMS-manageable. To add a section type (e.g. a vertical wants a block backed by live data):
1. Schema in `packages/content-schema/src/sections.mjs` (strict, plain text, size limits) + CI validation.
2. Renderer in `packages/scrapbook-ui` (real data only, empty state, no dummy defaults).
3. CMS editor form + permission/type registration in `apps/cms-studio` (classifier, branch kind, tests).
4. Register the type so `sections.json` can enable it; document it here.
A vertical-specific app change that bypasses the CMS (hardcoded content) is not allowed.

## 9. Rollout (one branch, one PR, one deploy)

1. Shared schema + CI + section loaders; renderers fed real data with empty states; `sections.json` drives nav; cleanup (§7); main-site People/leadership/events/projects.
2. CMS Sections screen, editors, request/publish pipeline, live leaderboard.
3. Docs (CLAUDE.md, AGENTS.md, this design), tests (schema, CI, integration, browser), EGM review, one PR.

## 10. Open questions

- Club-wide events on the main site: Superadmin-managed `content/club/events/` (proposed) — or verticals only?
- Default sections when this ships: everything off (portals show only blogs until Heads turn sections on), or keep today's per-vertical tabs turned on but empty?

## 11. v1.1 decisions (override earlier sections)

Owner decisions added 2026-11-28:
- **People is CMS-managed content**, not derived from roles.json: entries with name, role/title, team (office-bearers, pr, or a vertical), optional GitHub, photo. Photos may stay placeholders for now. Editors: a Superadmin (everyone), a vertical's Head (their vertical's people), and the **PR Head** (a new club-level role in roles.json, assigned by Superadmins) for all people. People may also be edited directly in the repo. Initial entries are seeded from roles.json (GitHub username as name, placeholder photo) so no invented person is shown.
- **Club-wide events**: yes, Superadmin-managed under `content/club/events/<slug>.md`; the main site shows them with every vertical's events.

From the EGM reviews (adopted):
1. **Defaults**: a vertical with no `sections.json` shows blogs only. Real content that exists today is migrated and switched on: CP / AI-ML / Cyber resource links become resource items; CP / AI-ML keep a roadmap section (the current editorial paths, unchanged, until a track-driven roadmap lands in v2).
2. **One generic item model**: events, projects, hall-of-fame, resources and people are all markdown-with-frontmatter item files sharing one loader and one CMS form driven by a per-type field config in `packages/content-schema/src/sections.mjs`. The leaderboard is the only JSON section, with a small table editor and CSV paste.
3. **Item ids** = file name, `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤60, immutable once published (rename = delete + new). Board and entry ids unique within the file; leaderboard entries get an `id`.
4. **Strict allowlist for section requests**: computed from the verified `canEditSection(author, scope, type)` and the PR's real file list (never the branch name): only `content/verticals/<v>/<type-dir>/*.md` (or `leaderboard.json`), plus new images under `apps/main-portal/public/uploads/<v>/`. `sections.json`, roles.json, other types/verticals, workflows, scripts, renames and non-added uploads are refused. Re-checked at merge against the exact head sha.
5. **Permissions evaluated against `main` at merge time** (live roles), never the PR branch; a revoked editor's open request can no longer be published.
6. **Schema validation runs server-side** in the CMS (trusted code) before publishing, in addition to CI; editor requests may never change workflow, script or package files (item 4), so they cannot influence CI.
7. **Trailer built server-side** from the session identity: `Published-by: @x <x@users.noreply.github.com> (editor|vertical_head|pr_head|superadmin)`. Commits before 2026-11-30 used the name `Section-edited-by`, which the commit check still accepts; grants/revocations are roles.json commits naming the grantor.
8. **Live leaderboard via the portal's own server**: a route in each portal reads the file from GitHub with `revalidate = 300` (same-origin, no CSP or campus rate-limit issue, survives a repo move by config), validates it with the shared schema, and the page falls back to the build snapshot on any error. `affected-apps.mjs` excludes exactly `content/verticals/<v>/leaderboard.json` from redeploys (CI still validates it).
9. **Dates**: club timezone IST; `time` is `HH:mm`; `endDate ≥ date`; "upcoming" = `endDate ?? date` ≥ today (IST). Leaderboard ranking = competition ranking (1, 2, 2, 4) by score descending, ties by name.
10. **Rendering**: text only, no `dangerouslySetInnerHTML` except markdown bodies through the existing sanitizer; links must be https; `rel="noopener noreferrer"` on external links.
11. **Components** take required real-data props (no sample defaults) and render empty states: events calendar with 0 events, podium with 0–2 entries, hall-of-fame shelf with 0 items, resources with 0 links. The portal's default scroll target is the first enabled section (blogs if none).
12. **Safe migration order**: move types into the schema module → required props with empty states → switch every caller (8 portals, main portal) → only then delete `data/projects.ts`, `data/events.ts`, `data/people.ts`, the `data/*` export, dummy arrays, pravatar, `metadata.json` `lead` (stop reading it first), dead components, sample posts and event. Tests rewritten accordingly.
13. **Extension rule enforced by tests**: one registry of section types drives the schema, portal renderers and CMS forms; a test fails if a type is registered in one place but not the others, or if `packages/scrapbook-ui` ships hardcoded content arrays.
14. **Scope of v1**: events, projects, hall-of-fame, leaderboard, resources, people, roadmap (existing editorial), club events. Track-driven roadmap and per-person display-name consent are v2.
15. **Delivery**: one branch, one PR, one deploy (Vercel limits), committed in the order of item 12 so it can be reviewed step by step.

## Batch requests (2026-11-29)

Item sections can be saved as ONE request: POST /api/sections with a changes list (1 to 30 item saves or removals, same scope and type; people may span teams). Permission is checked per item (per team for people) and everything is validated before anything is written. One commit, one PR, up to 40 files including new images. Publish re-checks every item at the exact head. Merge subject: feat(scope): update type (n changes) (#N), chore when every change is a removal. Leaderboard, roadmap and sections.json stay single-file requests. In the Studio, item changes wait in a Pending changes tray (kept per section in localStorage) until saved as one request.


## 12. SSN Hacks collections and production configuration (2026-11-30)

These decisions extend §11. Three new registry types use the existing section editor, per-type permissions,
Pending changes tray and reviewed PR/publish pipeline. They are available to any vertical that enables them;
SSN Hacks enables them now. No external database, feed or new publishing bypass is introduced.

### Collections

| CMS section | Repository path | Frontmatter |
|---|---|---|
| Hackathon Calendar | `content/verticals/<v>/hackathon-calendar/<slug>.md` | `title`, `date` (actual hackathon start, YYYY-MM-DD), optional `endDate` (actual end), optional `registrationStartDate` and `registrationDeadline`, optional positive `duration` with `durationUnit` (`hours` or `days`; supply both or neither), `organiser`, `url`, optional `description` |
| Senior Tapes | `content/verticals/<v>/senior-tapes/<slug>.md` | `title`, `description`, `url`, `source`, optional `thumbnail`, `type` (`video` or `article`, default video), optional `order` (0–999, default 100) |
| Find Your People | `content/verticals/<v>/find-people/<slug>.md` | `title`, `description`, `url`, `buttonLabel`, optional `order` (0–999, default 100) |

- Calendar items are external hackathons, **not** club Events. Multiple hackathons may share a date. An end
  date is inclusive and must not precede the start date. Date cells count every matching item; the inline
  clipboard lists their descriptions and direct external links. No API scraping or invented listings.
- Upcoming Events retains the existing three-nearest-upcoming books, date labels and interactions. It
  reads `events/`; adding an external calendar listing does not create an event book or a main-site event.
- Senior Tapes reads only `senior-tapes/`, ordered by `order`, then title. Resources remain independent in
  `resources/`; they never silently become interview tapes. Search, cassette selection and links consume
  these real entries. Empty cassettes are explicitly labelled coming soon and have no fabricated links.
- Find Your People uses the first ordered entry for its speech bubble and CTA. Additional entries are
  alternatives: the lowest `order`, then title wins. Collabicx is migrated from the existing hardcoded link
  into a real content item. No fake hackathons or interviews are seeded.
- All links require HTTPS. Tape thumbnails accept HTTPS image URLs or existing `/uploads/`/`/images/`
  references; **new uploads are not enabled** for these types. Upload isolation still covers only Event
  posters and People photos. These collections have no long-form markdown body editor.

### Configuration and order

`sections.json` is authoritative in production for both the page and navbar. It may now include `blogs`
exactly once to position or rename the always-enabled Blogs section. If absent, Blogs stays first for
backward compatibility. The CMS configuration editor offers Blogs as a movable, always-checked row;
Blogs permissions and post editing continue to use the existing article workflow, not section grants.
The development-only empty-design plan no longer forces extra SSN Hacks sections into production.

The published SSN Hacks configuration is:

1. Events, titled **Upcoming events**
2. Hackathon Calendar
3. Find People
4. Hall of Fame
5. Blogs
6. Senior Tapes

Projects and standalone Q&A are not enabled. Standalone Q&A and learning-track/roadmap/resource linking are separate follow-up work. Hall of Fame is documented in §13.
No content means an appropriate empty/coming-soon state, not a broken link or an invented entry.

### Editing and verification

In CMS Studio → Sections, choose the vertical, then the new collection. Add/edit items, stage them in
Pending changes and Save as a request. Publish after CI and the existing role/seal/staleness checks pass.
Heads or Superadmins enable/reorder sections under Shown on the portal; they may grant each new type
independently to that vertical's Members/Deputies. Calendar, tape and invitation edits trigger the normal
portal deployment after merge (they are static content, not live leaderboard data).

Regression coverage includes registration/path validation, unsafe links and invalid date ranges,
collection isolation, shared-date listings, disabled sections, explicit/legacy Blogs ordering, deployment
selection, per-section grants, validated CMS saves and reviewed publishing of all three new types.


Validation for this registration: CMS suite 803 passed; shared UI suite 40 passed; section/content
regressions and main terminal-order regression passed; CMS, SSN Hacks and main-portal TypeScript checks
passed. Generated SSN Hacks production HTML contains exactly the six configured sections, the real
Collabicx CTA and the coming-soon tape state. CMS and SSN Hacks compile and generate static pages, but
`next build` exits with the existing Next.js 16.4.4 `SecurityFatalError` upgrade notification, including on
retry. A complete production-build pass is therefore not claimed; framework upgrades are outside this
section-registration change. No external CMS request, PR merge or deployment was performed in testing.


## 13. Compatible Hall of Fame and featured-person capacity (2026-11-30)

Hall of Fame retains the original `people` array (1–8 `{name, photo?}` objects), `result`, `event`, `year`,
`summary` and optional story. `team` is optional: leave it blank for an individual with one person. The
UI title then uses their name. Old team-shaped items remain valid. `featured` defaults to false, retaining
old entries in the archive until explicitly featured; `order` defaults to 100 (integer 0–999).
CMS lists the complete archive. Portals show featured entries by order, newest year, display name and slug.
The regal frames, curtains, mobile interaction and Google Form CTA are unchanged.

Each vertical may feature at most THREE PEOPLE, not three entries. A featured two-person team uses two
places; four people in one featured entry is invalid. Unfeatured entries may keep up to eight people.
`validateHallOfFameCollection` is the shared invariant:
- CI validates all files, then counts the whole collection, even if its section is disabled.
- CMS save reads a complete immutable main snapshot, applies all batch adds/updates/removals and checks
  the resulting collection before creating any branch. The request is parented to that same snapshot.
- Publish applies the signed request over latest main and rechecks every resulting file and the count.
  Two separately valid requests do not reserve places; a later publish must still fit current main.
  Conflicts keep the request open and main unchanged. Unfeature/delete and replace in one batch.

Publish uses an exclusive Git lightweight tag `cms-hall-of-fame-lock-<vertical>`, created with the publish
credential and pointing to the request head. It serializes Hall of Fame publishes across CMS instances.
A second publisher receives a retry message. Under the lock, item staleness and whole-collection capacity
are rechecked before the normal squash merge. Cleanup runs in finally, including failure paths. No timer
steals a lock: after an instance crash/API cleanup failure, a Superadmin must verify no publish is running,
inspect PR/main state, then remove the stale lock tag. This fails closed without a database or local mutex.
Direct repository changes must follow full-collection CI and merge governance and must not bypass the
lock during an active CMS publish. Collection reads use a recursive Git tree pinned to a SHA; truncated
or unreadable collections block saves/publishes rather than silently undercounting a capped directory.

Each person row accepts an optional upload or safe existing image reference. Nested upload slots are
`people.0.photo` through `people.7.photo`; Event posters and People photos remain top-level. Invalid or
out-of-range slots, duplicate slots, unsafe/unreferenced images and cross-scope files are rejected.
Existing per-image, aggregate request-size and file-count limits remain. Portraits stay on the request
branch until reviewed publication. Removing a person row reindexes pending portrait slots; blank rows
must be removed or completed so images cannot silently shift to a different person.

Readers use https://forms.gle/wBse21iGCKcVn97D7 . Leads review responses and create the achievement in
CMS Studio → Sections → Hall of Fame, stage, save a request and publish after checks. There is no automatic
Google Forms ingestion or unreviewed publication.

Regression coverage: legacy teams, optional team, boolean roundtrips, archive preservation, mixed-entry
portrait counts, whole-collection CI with the section disabled, batch capacity, atomic replacement,
nested portrait isolation/invalid indices, and sequential plus simultaneous competing requests.

Validation for this revision: CMS 812 tests, shared UI 40 tests and script/content/CI 99 tests passed.
CMS and SSN Hacks TypeScript checks pass. The monorepo build was run; a TypeScript error found there
was corrected. Compilation/type checks and page generation proceed, but builds still exit with the
existing Next.js 16.4.4 SecurityFatalError upgrade notification (including the CMS retry). A complete
production-build pass is not claimed; dependency remediation is separate from this Hall of Fame change.
All publishing/concurrency tests use the fake GitHub service; no real CMS request or merge was made.


## 14. Dedicated community Q&A (2026-11-30)

`q-and-a` is a vertical JSON section with `version:1`, required `introduction` (1–300 characters) and
optional `guidance` (up to 240). It has no author-editable thread identifier. CMS Studio → Sections → Q&A
uses the existing section grants, signed request, live permission, schema, CI, staleness and publish checks.
Introduction/guidance edits redeploy normally; visitor questions/replies are live through the existing
GitHub Discussions/giscus service, not a new database or content-file collection.

SSN Hacks enables Q&A after Senior Tapes through sections.json; navbar, restore anchors and page order
follow that configuration. Other verticals gain the reusable capability but stay unchanged unless enabled.
The board reuses margin-notes styling with a pinned guidance note, left-aligned terminal heading, scroll
assembly/exit and replay on navbar navigation. It does not intercept scrolling. Thread height grows with
content in the document instead of trapping the reader in a fixed-height nested scroll area.

Stable term: `section:<vertical>/q-and-a` (SSN Hacks: `section:ssnhacks/q-and-a`). Post, track and topic
terms are unchanged. Titles, custom copy, domains and section ordering never change this identity.
The existing configured category (currently Announcements) and GitHub sign-in are reused; no new category
or permissions were created. GitHub discussion permissions/moderation apply. This is an open question/
reply board, not a seeded FAQ or a promise of accepted-answer controls. Readers can read without signing
in; GitHub sign-in is required to participate. Sign-in returns to #section-q-and-a. Existing articles keep
their original return-URL behavior.

Disabled/unconfigured comments, disabled verticals or absent Q&A content show an honest unavailable state.
Widget failures retain the existing retry/loading and direct GitHub fallback. Development origins are not
added to giscus.json; local UI checks cannot prove authenticated posting, and tests never publish fake
questions. Registry/schema/CI, CMS save/publish/grants, independent loading/disable behavior, stable terms,
sign-in return anchors and configured section ordering have regression coverage.

Verification: 822 CMS tests, 41 shared UI tests and 102 script/content/CI tests pass. CMS and SSN Hacks
TypeScript checks pass. Production SSN Hacks compilation, TypeScript and static generation complete;
the command and full monorepo build still exit with the pre-existing Next.js security upgrade warning,
so no complete build pass is claimed. The generated site was served locally and checked at desktop and
390px mobile widths: seventh navbar entry, direct anchor, entrance replay, stacked margin note, readable
paper and no horizontal document overflow. Local giscus origin restrictions produced the expected direct
GitHub fallback; authenticated posting and live moderation were not tested or performed.

The unavailable-widget fallback is scoped to the current stable term in GitHub Discussions search.
It must not send readers to the repository-wide feed and imply an unrelated blog thread is this Q&A board.
The first real question/reaction creates the dedicated thread through giscus; no example questions are seeded.


## Production empty designs (2026-12-01)

Enabled sections keep their original interactive design when awaiting their first publication, in production as well as locally. Projects use the unrolling charts; Events use the books and shelf; Hall of Fame uses empty portrait frames and curtains; Leaderboard uses an unranked coming-soon podium; Roadmap retains its journey. These are explicitly labelled empty designs, never published sample entries. Real CMS data replaces the empty design automatically on the next content deployment (or live leaderboard refresh).

The main portal retains Projects, Events, People and Roadmap in its navbar and terminal even without content. Each vertical's intended sections are now explicitly registered in its `sections.json`, including Blogs in its original position. CMS configuration remains authoritative: disabling a section removes it; no production-only hardcoded injection overrides the CMS. SSN Hacks intentionally has no Projects section. Development-only fallback plans remain a local aid for configurations that do not exist.


## Club sections on the main site and public links (2026-12-01)

**Owner decisions.** The Club can switch on every section type a vertical has, plus People; today only events, roadmap and people are on (`content/club/sections.json`, validated with scope `club`, never `blogs`; `CLUB_SECTION_TYPES` and `CLUB_CONFIG_PATH` in the shared schema). The registry (`SECTION_TYPES[type].scopes`) says which types exist at club scope, and `parseSectionPath`, CI folder lists and the CMS derive from it.

**Main site.**
- `loadClubSections(root)` (content-render) loads the Club's switched-on sections exactly like a vertical's. `loadAllEvents` includes club events only while the Club has events on; `loadAllProjects` includes club projects (scope `club`, labelled "Coding Club") while it has projects on, next to every vertical's.
- `homePages` / `landingCommands` (apps/main-portal `lib/home-pages.ts`) take `{ clubSections }`. Home, About, Verticals, Projects, Blogs and Join always exist; Events, People and Roadmap exist only while on; every other switched-on type becomes a home section (`ClubSection` in scrapbook-ui, same components as the portals) and a page at `/<type>` (`app/[section]/page.tsx`, 404 when off). `/events` and `/people` 404 while off.
- The club leaderboard is live: `app/api/leaderboard/route.ts` (scope `club`) reads `content/club/leaderboard.json`; the path is in `LIVE_CONTENT_PATTERNS`.
- CI (`scripts/validate-content.mjs`) validates `content/club/sections.json`, every club item folder (derived from the registry, including people team folders), club `leaderboard.json`, `q-and-a.json`, `roadmap.json`, stray files and the club Hall of Fame three-person cap. `verify-commit.mjs` accepts `Published-by: ... (office_bearer)`.

**Public links.** A club post lives at `/blog/club/<slug>` on the main site. A vertical's post lives on that vertical's portal (`https://<domain>/posts/<slug>`) and its pages live there too, so the main site only redirects: `/blog/<vertical>`, `/blog/<vertical>/<slug>` and `/verticals/<vertical>` (permanent, built from `portals.json` in `apps/main-portal/redirects.mjs`; `/blogs/*` goes to `/blog/*`). The main sitemap lists club posts only and club post pages carry a canonical. One helper, `postUrl(vertical, slug)` in `packages/scrapbook-ui/src/portals.ts`, builds every post link; portal post tag chips go to the portal's own `/#section-blogs` (`portalTagHref`).

**Guards.** `scripts/__tests__/club-site.test.mjs`, `public-links.test.mjs`, the club rule in `sections.test.mjs`, `leaderboard-route.test.mjs`, `verify-commit.test.mjs`, `packages/scrapbook-ui/tests/post-url.test.ts`.

### Roadmap learning connections

Roadmaps retain five stops and the existing smooth journey. In CMS Studio → Sections → Roadmap, each stop may name a published learning-track file (`trackSlug`, without `.json`) and up to twelve Resource Room files (`resourceSlugs`, without `.md`). The optional roadmap-wide `guideResource` names a resource whose title and external URL become the detailed-guide action. These are references to published content, not extra copies of its title or URL.

The topic panel and accessible roadmap list expose the same actions. Missing/unpublished references are hidden; disabling Resources also hides its station actions. Resource Room actions use the current portal with `?resources=<comma-separated-slugs>#section-resources`, filter the original cabinet to those cards, and offer “Show all resources.” Learning tracks open the current portal's existing track reader, including its topics, optional subtopics and resources. Existing roadmaps without these optional fields remain unchanged. AI/ML reads its published tracks so new tracks are available after the usual CMS publication and deployment; a stop must reference the chosen track explicitly.
