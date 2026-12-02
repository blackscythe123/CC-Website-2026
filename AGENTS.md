<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 🤖 Strict Operating Rules for AI Agents Working in this Repository

All AI assistants (Antigravity, Claude, Copilot, Cursor, etc.) and human contributors MUST strictly abide by the following constraints:

---

## 1. Zero Database Constraint (Absolute Rule)
- **NEVER** introduce, recommend, or configure an external database (e.g. PostgreSQL, Prisma, Supabase, SQLite, Firebase, MongoDB).
- Git trees, commits, branches, and GitHub Pull Requests are the **SOLE database** of this application.
- Client-side drafts are cached in IndexedDB (`CodingClubCMS`) to survive browser reloads, crashes, and power cuts.
- All persistent state (posts, vertical metadata, user roles) lives directly in the Git repository:
  - Roles: `content/club/roles.json`
  - Permissions: `.github/CODEOWNERS`
  - Vertical Articles: `content/verticals/<vertical-slug>/posts/<slug>.md`
  - Club Announcements: `content/club/posts/<slug>.md`

---

## 2. Package Manager: STRICTLY pnpm ONLY
- **NEVER** use `npm`, `yarn`, or `bun`.
- Monorepo workspace linking, Turborepo builds, and lockfile resolution strictly require `pnpm` (version `10.x`).
- **Enforcement**:
  - `package.json` contains `"preinstall": "npx only-allow pnpm"`.
  - Attempting to run `npm install` or `yarn install` will immediately fail and abort with:
    `Use "pnpm install" for installation in this project.`
  - Always run scripts via `pnpm`: e.g. `pnpm dev:portal`, `pnpm dev:cms`, `pnpm build`, `pnpm -r build`.

---

## 3. Commit Message Discipline & Local Git Hook
- **Commit Message Format**:
  - Must be a **single line under 25 words**: `<tag>: <short message>`.
  - Allowed tags: `feat`, `fix`, `chore`, `docs`, `refactor`, `style`, `test`, `security`.
  - Examples:
    - `feat(portal): add interactive terminal hero canvas`
    - `fix(governance): enforce anti-self-approval on pull requests`
    - `docs(agents): update vertical template and pnpm instructions`
- **Co-Authoring Policy (Real Humans Only)**:
  - Genuine human collaboration is supported via standard Git trailers:
    `Co-authored-by: Real Name <actual_email@domain.com>`
  - **Real Email Requirement**: Co-author emails MUST be actual personal or institutional email addresses (e.g. `@gmail.com`, `@ssn.edu.in`). No-reply addresses (`noreply`, `users.noreply.github.com`, `bot@...`) are strictly forbidden.
  - **Zero AI Trailers**: NEVER include AI assistant trailers (`Claude`, `ChatGPT`, `Antigravity`, `Copilot`, `Gemini`, etc.).
- **Enforcement Mechanism**:
  - **Local Hook**: Configured via Git's `core.hooksPath` pointing to `.githooks/commit-msg` (with fallback in `.git/hooks/commit-msg`), which runs `node scripts/verify-commit.mjs`.
  - **Auto-Installation**: Running `pnpm install` automatically activates this hook via the `"prepare": "node scripts/install-hooks.mjs"` script.
  - **CI Gate**: Enforced in GitHub Actions (`.github/workflows/content-ci.yml`) on every push and Pull Request. Violations immediately fail the build.

---

## 4. 8 Official Technical Verticals & Subdomain Mapping
The club is organized into exactly **8 official technical engineering verticals**:
1. `ai-ml`: **AI / ML** (`ai.codingclub.tech`)
2. `ar-vr-game-dev`: **AR, VR & Game Dev** (`arvr.codingclub.tech`)
3. `competitive-programming`: **Competitive Programming** (`cp.codingclub.tech`)
4. `cybersecurity`: **Cyber Security** (`cybersecurity.codingclub.tech`)
5. `ssnhacks`: **SSN Hacks** (`hacks.codingclub.tech`)
6. `design-ui-ux`: **Design & UI/UX** (`design.codingclub.tech`)
7. `full-stack`: **Full Stack** (`web.codingclub.tech`)
8. `open-source`: **Open Source (OSS)** (`oss.codingclub.tech`)

- **Strict Vertical Guardrails**:
  - Do NOT invent or restore fake/placeholder verticals (`blockchain`, `cloud-devops`, `iot-embedded`, `mobile-dev`).
  - `Office Bearers` and `PR` are administrative, NOT technical verticals.
  - Club-wide announcements belong exclusively to the `club` partition (`content/club/posts/[slug].md`).

---

## 5. Vertical Portal Template Architecture (`apps/vertical-portal-template`)
All vertical web applications in `apps/` (`apps/ai-ml-portal`, `apps/full-stack-portal`, etc.) are derived from the standardized template at `apps/vertical-portal-template`:
- **Identity via `portal.config.json`**:
  Each vertical portal MUST inherit its identity from its local `portal.config.json`:
  ```json
  {
    "slug": "ai-ml",
    "name": "AI / ML",
    "tagline": "Exploring intelligence, neural architectures, and autonomous agents.",
    "subdomain": "ai.codingclub.tech",
    "theme": { "accent": "#7C3AED", "darkAccent": "#A78BFA" }
  }
  ```
- **Content Consumption**:
  - Portals consume content directly from `content/verticals/<vertical-slug>/posts/*.md` via `gray-matter`.
  - Never hardcode mock posts; always use static filesystem helpers (`src/lib/posts.ts`).
  - Export `generateStaticParams` for SSG so all articles are pre-rendered as pure static HTML.

---

## 6. Main Portal Design & Flow (`apps/main-portal`)
The central hub connecting all 8 technical verticals, cross-vertical blog index (`/blog` and `/blog/[vertical]/[slug]`), upcoming events, and core team directory:
- **Aesthetic Identity**:
  - Retro-terminal accents (`ssn@codingclub:~$`), monospace command boxes, and blinking cursors (`_`).
  - Warm cream canvas (`#F9F6F0`), high-contrast ink typography, vibrant accent sticky notes, and polaroid cards.
  - Avoid generic corporate AI slop (no generic purple SaaS gradients or empty placeholder cards).
- **Navigation & Routing**:
  - `/`: Hero terminal, vertical sticky tabs, recent cross-vertical articles.
  - `/blog`: Filterable technical blog feed across all 8 verticals.
  - `/blog/[vertical]/[slug]`: Markdown article reader with author attestation.
  - `/verticals/[slug]`: Deep dive into specific technical vertical.

---

## 7. Editorial Review & Media Isolation Pipeline
- **No Direct Pushes to Main**:
  - Direct pushes to `main` are strictly forbidden for content.
  - Submissions create isolated draft branches: `draft/<vertical>/<slug>-<id>` and open Pull Requests.
- **Media Isolation**:
  - Mid-post images and cover banners are committed strictly to the **draft branch** under `apps/main-portal/public/uploads/` during post submission. Media NEVER touches `main` without review.
- **Review Quorums**:
  - Member post: 2 Deputy approvals OR 1 Vertical Head OR 1 Superadmin.
  - Deputy post: 1 Vertical Head OR 1 Superadmin.
  - Vertical Head post: 1 Superadmin.
  - Anti-Self-Review: Deputies and Members can never approve or merge work they wrote or edited. Superadmins (everywhere) and a Vertical Head (in their own vertical) have full control and may publish their own work through the Studio; it still goes through a PR, CI must pass first, the server merges it with `CMS_PUBLISH_TOKEN`/`GITHUB_ADMIN_TOKEN` (GitHub ignores self-approvals), and the merge is marked `Self-published-by` (owner decision 2026-11-16). Heads keep plain write access on GitHub.

---

## 8. Deploys Only for Changed Apps (GitHub Actions CD)
- Vercel projects are **not** Git-connected. Production deploys run from `.github/workflows/content-ci.yml` (Vercel CLI, `VERCEL_TOKEN` secret) after CI passes on `main`.
- Each app deploys only if its files changed since **its own** last successful deploy (`scripts/find-deploy-bases.mjs` + `scripts/detect-changed-apps.mjs`; rules in `scripts/lib/affected-apps.mjs`).
- Changes affecting only documentation (`AGENTS.md`, `CLAUDE.md`, `README.md`), `docs/`, CI workflows, or non-app scripts deploy nothing.

---

## 9. Brutal Honesty Protocol
- Never blindly agree with flawed architecture, broken logic, or invalid specifications.
- Directly critique and correct bugs and architectural holes before producing code.
- Only agree when the solution is objectively sound, robust, and verified. Never be a yes-man.

---

## 10. Naming Rule
- Strictly "Coding Club", "SSN Coding Club", or "CC". NEVER use "Apex".

## 11. Every Portal Feature Is CMS-Managed

No portal content is hardcoded. Besides blogs, everything a portal shows (events, projects, hall of fame, resources, leaderboard, roadmap, and the main site's People) is a *section*: real files under `content/`, validated by `packages/content-schema/src/sections.mjs`, switched on per vertical in `content/verticals/<v>/sections.json`, and edited only through CMS Studio → Sections (PR on `section/<scope>/...`, published after server-side checks and green CI). Shared components take real props and show empty states; never add sample/dummy data or default props with fake content.

To add a new section type, or one backed by live data, follow the checklist in `CLAUDE.md` §4: schema in `sections.mjs`, renderer in `packages/scrapbook-ui` registered in `VerticalPortalHome`, CMS form + pipeline tests in `apps/cms-studio`, and for live data a cached portal route plus an entry in `LIVE_CONTENT_PATTERNS` (`scripts/lib/affected-apps.mjs`). `scripts/__tests__/sections.test.mjs` enforces it. Design: `docs/designs/vertical-sections.md`.

**Read before touching any `apps/*-portal/`: a vertical's own custom features (owner decision 2026-12-02, after PR #79's AR/VR viewers).** A vertical team may build a feature of its own in code (an interactive demo, a game, a viewer). It does not have to be CMS-managed, but CMS sections always come first and must never break:
1. Build it only inside that vertical's app (`apps/<vertical>-portal/`). Do not change `packages/`, another vertical's app, the main site or the CMS for it unless the owner asked for it first.
2. `page.tsx` keeps `<VerticalPortalHome … sections={getSections()} …/>` first and unchanged. Never put anything before it, wrap it, filter its sections or change `src/lib/sections.ts`. New routes and pages of your own are fine.
3. Two ways to show it on the home page:
   - **Not in the nav** (the default): render it after `<VerticalPortalHome>`. It stays below every CMS section.
   - **In the nav, movable and switchable by the Head**: declare it in `apps/<portal>/custom-sections.json` with the same `{ "type": "custom-<id>", "title": "…" }` entries as `sections.json` (its `$comment` explains the file), export the blocks from `src/custom-sections.tsx` as `CUSTOM_SECTIONS`, pass `custom={CUSTOM_SECTIONS}` to `<VerticalPortalHome>` and `customTypes` to `<VerticalNavbar>`. The Head then switches it on/off, moves and renames it in CMS Studio → Sections ("built by the team"); its content stays in code. A `custom-…` entry with no code behind it shows nothing, and CI rejects one the portal doesn't declare. Example: `apps/ar-vr-portal`.
4. Never reuse a CMS anchor id (`section-<type>`, `section-blogs`).
`scripts/__tests__/portal-custom-features.test.mjs` enforces this, `pnpm run test:content` checks the declarations, and `scripts/agent-hooks/portal-rules.mjs` shows these rules to an AI agent the first time it edits a portal (Claude Code hook in `.claude/settings.json`) and runs the guard in the git pre-commit hook for everyone.
