# 📜 SSN Coding Club Architecture & Engineering Guidelines

This document serves as the single source of truth for all human developers, vertical heads, and AI engineering assistants contributing to the **SSN Coding Club (CC)** monorepo.

---

## 🏛️ 1. Core Architectural Tenets

1. **Zero Database Rule (Absolute Constraint)**:
   - There is **NO external database** (no Postgres, MongoDB, Prisma, Supabase, or Firebase).
   - Git is the single source of truth for all content, roles, portals, and media.
   - All article drafts, editorial approvals, role permissions, and asset uploads are executed through Git trees, commits, branches, and Pull Requests via the GitHub Octokit API.
   - Local drafts and unsaved edits live inside browser client **IndexedDB** (`CodingClubCMS`) to guarantee crash and power-loss recovery without requiring backend storage.

2. **Autonomous Engineering Verticals**:
   - The club is organized into **8 official technical engineering wings**:
     1. `ai-ml`: **AI / ML** (`ai.ssncc.in`)
     2. `ar-vr-game-dev`: **AR, VR & Game Dev** (`arvr.ssncc.in`)
     3. `competitive-programming`: **Competitive Programming** (`cp.ssncc.in`)
     4. `cybersecurity`: **Cyber Security** (`cybersecurity.ssncc.in`)
     5. `ssnhacks`: **SSN Hacks** (`hacks.ssncc.in`)
     6. `design-ui-ux`: **Design & UI/UX** (`design.ssncc.in`)
     7. `full-stack`: **Full Stack** (`web.ssncc.in`)
     8. `open-source`: **Open Source (OSS)** (`oss.ssncc.in`)
   - Administrative wings (`Office Bearers`, `PR`) are strictly non-technical and do not have vertical article partitions.
   - Club-wide announcements exist under the root `club` partition (`content/club/posts/[slug].md`).

3. **Subdomain Project Architecture & Production Transition**:
   - Each vertical will eventually operate as its own independent subdomain web application (e.g., `web.ssncc.in`, `hacks.ssncc.in`).
   - The monorepo provides a clean, standardized Black & White starter template at `apps/vertical-portal-template`.
   - Any new vertical web application in `apps/` must inherit `portal.config.json` and consume content from `content/verticals/[vertical-slug]/posts`.
   - **Production domains (owner decision 2026-12-03):** every site lives on `ssncc.in`: `ssncc.in` (main), `cms.ssncc.in`, and `ai`, `arvr`, `cp`, `cybersecurity`, `hacks`, `design`, `web`, `oss` `.ssncc.in`. Hosting is the Vercel team `ssncc1` (project per app in `.github/vercel-projects.json`); DNS stays on Cloudflare (records "DNS only"). The old `cc-*.vercel.app` sites are retired, not kept as aliases. Addresses are read from `content/club/portals.json` and `content/club/site.json` only; `scripts/__tests__/vercel-projects.test.mjs` fails on anything else.

---

## 🛡️ 2. Multi-Tier Governance & Editorial Pipeline

| Role | Permissions & Authority | Editorial Quorum Required to Merge Post |
|---|---|---|
| **Superadmin** | Global club governance with full access in every vertical: write for all wings, publish club-wide announcements, review and merge PRs across all verticals (including their own), manage roles in `roles.json` / `CODEOWNERS`, manage every portal section and appoint PR Heads. | None — may publish their own work (any Superadmin) |
| **Vertical Head** | Full authority over assigned vertical(s): draft, edit, unpublish/restore, manage learning tracks, review and merge any PR within their vertical (including their own and a Superadmin's). No authority outside their vertical. Can appoint Deputies and Members in their vertical. Strictly 1 Head per vertical. | None in their own vertical — may publish their own work (or any Superadmin) |
| **Deputy** | Second-in-command for assigned vertical(s). Authorized to review Member articles and manage assigned vertical content. Can appoint Members in their vertical. | 1 Vertical Head OR 1 Superadmin |
| **Member** | Technical club member. Can draft articles for their assigned vertical via CMS Studio. Articles are automatically staged onto draft Git branches (`draft/[vertical]/[slug]-[id]`) and submitted as PRs for review. | 2 Deputy approvals OR 1 Vertical Head OR 1 Superadmin |

---

## 🔒 3. Anti-Bypass & Security Rules

1. **No Direct Pushes to Main**:
   - CMS Studio creates feature draft branches (`draft/[vertical]/[slug]-[id]`) and opens Pull Requests.
   - Direct merges or direct media uploads to `main` are strictly forbidden for content.
2. **Anti-Self-Review for Deputies and Members**:
   - Deputies and Members can NEVER approve or merge work they wrote or edited (enforced at API route level).
   - Superadmins (everywhere) and a Vertical Head (in their own vertical) have full control and may publish their own work through the Studio's "Publish" button. It still goes through a PR, never a direct push to `main` (owner decision, 2026-11-16).
   - GitHub's `main` ruleset (1 approving review + the `Validate Content & Build Apps` check) is unchanged, and Heads keep plain write access on GitHub. Because GitHub never counts an approval from a PR's own opener, the Studio server merges a self-publish with `CMS_PUBLISH_TOKEN` (falls back to `GITHUB_ADMIN_TOKEN`) only after every Studio check passed, including green CI on the exact version. The merge carries a `Self-published-by:` trailer and a PR comment.
3. **Anti-IDOR Verification**:
   - The review and draft APIs never trust client-supplied metadata. The server parses the real PR markdown file, author ownership, and branch ref directly from GitHub before authorizing revisions or approvals.
4. **Media Deferred Upload & Draft Isolation**:
   - Images inserted in CMS Studio remain in browser memory / IndexedDB until final submission.
   - Upon draft submission, images are committed to `apps/main-portal/public/uploads/` on the **isolated draft branch**, never touching `main` without formal review.
5. **Changed-App Deploys (GitHub Actions CD)**:
   - Vercel projects (team `ssncc1`) are not Git-connected; production deploys run from GitHub Actions via the Vercel CLI after CI passes on `main`.
   - Each app deploys only when its files changed since its own last successful deploy (`scripts/lib/affected-apps.mjs`). Documentation, `docs/`, CI configuration and administrative scripts deploy nothing.

---

## 🧩 4. Every Portal Feature Is CMS-Managed (Sections)

Owner rule (2026-11-28): **nothing on a portal is hardcoded content.** Each block a vertical shows besides its blogs is a *section* the vertical switches on in CMS Studio → **Sections**, with real content in Git:

| Section | Files | Notes |
|---|---|---|
| Events | `content/verticals/<v>/events/<slug>.md` (club: `content/club/events/`) | upcoming/past by date, IST |
| Projects | `content/verticals/<v>/projects/<slug>.md` | |
| Hall of Fame | `content/verticals/<v>/hall-of-fame/<slug>.md` | optional team + people; at most three featured people across the collection |
| Hackathon Calendar | `content/verticals/<v>/hackathon-calendar/<slug>.md` | external dated links, separate from Events |
| Senior Tapes | `content/verticals/<v>/senior-tapes/<slug>.md` | interviews/preparation links, separate from Resources |
| Find Your People | `content/verticals/<v>/find-people/<slug>.md` | primary invitation/link by display order |
| Q&A | `content/verticals/<v>/q-and-a.json` | editable introduction/guidance; separate GitHub Discussions thread |
| Resources | `content/verticals/<v>/resources/<slug>.md` | the vertical's blogs are listed too |
| Leaderboard | `content/verticals/<v>/leaderboard.json` | **live**: portals re-read it every ~5 min, no redeploy |
| Roadmap | `content/verticals/<v>/roadmap.json` (club: `content/club/roadmap.json`) | exactly 5 stops |
| About | `content/verticals/<v>/about.json` (club: `content/club/about.json`) | short `tagline` (up to 4 lines) shown on the main site's sticky note, the card that opens the portal and the People page, even while the section is off; plus an optional heading + plain-text intro shown when the section is on; the Club's fills the main site's About letter |
| People (main site) | `content/club/people/<team>/<slug>.md` | team = office-bearers, pr or a vertical |

Every type above except People also exists for the **Club** under `content/club/` (same file names: `content/club/projects/`, `hall-of-fame/`, `resources/`, `leaderboard.json`, `q-and-a.json`, ...), shown on the main site once switched on.


- **The Club's sections (main site, owner decision 2026-12-01):** `content/club/sections.json` (validated with scope `club`: every section type incl. People, never `blogs`) lists which club sections are on and in what order. Today: events, roadmap, people. The main site home, nav, terminal commands, sitemap and pages follow it: a section switched off disappears everywhere, one switched on gets a home section and a page at `/<type>` from real content only, with an empty state. Club projects show together with the verticals' projects, labelled "Coding Club"; club events show with the verticals' events. The club leaderboard is live (`content/club/leaderboard.json` via the main site's `api/leaderboard`).
- `content/verticals/<v>/sections.json` lists which sections are on and in what order; it drives the portal home and nav. No file = blogs only. An explicit `blogs` entry positions Blogs within that order; legacy lists without it keep Blogs first. Blogs remains always enabled.
- One shared schema (`packages/content-schema/src/sections.mjs`) is used by CI, the portals and the CMS. Shared components show an empty state, never sample data.
- **Who edits:** a Superadmin (everything), the vertical's Head (their vertical; turns sections on/off and gives section access), Members/Deputies the Head granted a section to (`section_editors` in `roles.json`; a `people` grant covers only that vertical's own team on the People page), PR Heads (`pr_heads`, every People entry; appointed by Superadmins). Club sections (`content/club/**`, `content/club/sections.json`): Superadmins and Office Bearers (`office_bearers` in `roles.json`) edit all of them and switch them on/off; a Superadmin may grant a single club section to anyone (`club_section_editors`; no vertical membership needed). Office Bearers never get People access and never grant access. Their publish commits carry `Published-by: @login <login@users.noreply.github.com> (office_bearer)`.
- **How it publishes:** every change is a PR on `section/<scope>/<type>-<id>` changing exactly one section file (+ new images under `apps/main-portal/public/uploads/sections/<scope>/`). Anyone allowed to edit that section publishes it from the Studio after the server re-checks the file allowlist, everyone's permission on `main` at that moment, the schema on the exact commit, "nothing newer on main" and green CI; it then merges with the publish token and a `Published-by:` trailer (who pressed Publish; older commits say `Section-edited-by:`).

**Public links (owner rule, 2026-12-01):** a club post lives on the main site at `/blog/club/<slug>`; a vertical's post lives on THAT vertical's portal at `https://<portal domain>/posts/<slug>` (domains from `content/club/portals.json`); vertical-owned pages live on the portal (the main site's `/verticals/<slug>`, `/blog/<vertical>` and `/blog/<vertical>/<slug>` redirect there permanently; the main sitemap lists club posts only; a portal's tag chips go to its own `/#section-blogs`). Build every post link with `postUrl(vertical, slug)` from `@coding-club/scrapbook-ui/portals`, never by hand. `scripts/__tests__/public-links.test.mjs` fails on a hand-built `/blog/${vertical}/...` link.

**Adding a new kind of section (including one backed by live data):**
1. Add the type with a strict schema to `SECTION_TYPES` in `packages/content-schema/src/sections.mjs` (plain text, https links, size limits) and to its path helpers.
2. Render it in `packages/scrapbook-ui` from real props only, with an empty state, and register it in `VerticalPortalHome`'s `blocks`.
3. Give it a form in the CMS Sections screen (and, if the Club can use it, render it for the main site in `packages/scrapbook-ui/src/components/ClubSection.tsx`) and keep `classifySectionFiles` / tests in `apps/cms-studio` covering it.
4. Live data: read it at request time through a portal route with a short cache (like `api/leaderboard`) and add its path to `LIVE_CONTENT_PATTERNS` in `scripts/lib/affected-apps.mjs`.
`scripts/__tests__/sections.test.mjs` fails if a type is missing from the schema, the portal renderer or the CMS, or if sample content returns to the shared UI package. Hardcoding content in an app to skip the CMS is not allowed.

**A vertical's own custom features (owner decision 2026-12-02, after PR #79's AR/VR viewers).** A vertical team may build a feature of its own in code (an interactive demo, a game, a viewer). It does not have to be CMS-managed, but CMS sections always come first and must never break:
1. Build it only inside that vertical's app (`apps/<vertical>-portal/`). Do not change `packages/`, another vertical's app, the main site or the CMS for it unless the owner asked for it first.
2. `page.tsx` keeps `<VerticalPortalHome … sections={getSections()} …/>` first and unchanged. Never put anything before it, wrap it, filter its sections or change `src/lib/sections.ts`. New routes and pages of your own are fine.
3. Two ways to show it on the home page:
   - **Not in the nav** (the default): render it after `<VerticalPortalHome>`. It stays below every CMS section.
   - **In the nav, movable and switchable by the Head**: declare it in `apps/<portal>/custom-sections.json` with the same `{ "type": "custom-<id>", "title": "…" }` entries as `sections.json` (its `$comment` explains the file), export the blocks from `src/custom-sections.tsx` as `CUSTOM_SECTIONS`, pass `custom={CUSTOM_SECTIONS}` to `<VerticalPortalHome>` and `customTypes` to `<VerticalNavbar>`. The Head then switches it on/off, moves and renames it in CMS Studio → Sections ("built by the team"); its content stays in code. A `custom-…` entry with no code behind it shows nothing, and CI rejects one the portal doesn't declare. Example: `apps/ar-vr-portal`.
4. Never reuse a CMS anchor id (`section-<type>`, `section-blogs`).
`scripts/__tests__/portal-custom-features.test.mjs` enforces this, `pnpm run test:content` checks the declarations, and `scripts/agent-hooks/portal-rules.mjs` shows these rules to an AI agent the first time it edits a portal (Claude Code hook in `.claude/settings.json`) and runs the guard in the git pre-commit hook for everyone.

---

## 💻 5. Code & Commit Standards

- **Commit Messages**: Single-line format `<tag>: <short message>` under 25 words. Real human co-authors permitted via `Co-authored-by: Name <actual_email>` (real personal/institutional emails only; no-reply and bot emails forbidden). Zero AI trailers or attribution.
- **Naming Convention**: Strictly "Coding Club", "SSN Coding Club", or "CC". Never use "Apex".
- **CI Validation**: Always run `pnpm run test:content` to verify schema, kebab-case slugs, portal mappings, and frontmatter.
- **Monorepo Build Integrity**: Always verify with `pnpm -r build` before pushing structural changes.
