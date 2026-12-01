# SSN Coding Club Monorepo

The website of **SSN Coding Club (CC)**: a main site, eight vertical portals and **CMS Studio**, a Git-backed content studio. There is **no database**: every article, event, role and image lives in this repository, and every change goes through a pull request.

The rules every contributor and AI assistant must follow are in [`CLAUDE.md`](CLAUDE.md). This README is the overview.

---

## Sites

Addresses come from [`content/club/portals.json`](content/club/portals.json) and [`content/club/site.json`](content/club/site.json). They are the current Vercel addresses until the `*.codingclub.tech` domains are set up (then only `portals.json` changes).

| App | Folder | Live address | Planned domain |
|---|---|---|---|
| Main site | `apps/main-portal` | https://cc-main-portal.vercel.app | `codingclub.tech` |
| CMS Studio | `apps/cms-studio` | https://cc-cms-studio.vercel.app | |
| AI / ML | `apps/ai-ml-portal` | https://cc-ai-ml-portal.vercel.app | `ai.codingclub.tech` |
| AR, VR & Game Dev | `apps/ar-vr-portal` | https://cc-ar-vr-portal.vercel.app | `arvr.codingclub.tech` |
| Competitive Programming | `apps/cp-portal` | https://cc-cp-portal.vercel.app | `cp.codingclub.tech` |
| Cyber Security | `apps/cybersecurity-portal` | https://cc-cybersecurity-portal.vercel.app | `cybersecurity.codingclub.tech` |
| SSN Hacks | `apps/ssnhacks-portal` | https://cc-ssnhacks-portal.vercel.app | `hacks.codingclub.tech` |
| Design & UI/UX | `apps/design-portal` | https://cc-design-portal.vercel.app | `design.codingclub.tech` |
| Full Stack | `apps/full-stack-portal` | https://cc-full-stack-portal.vercel.app | `web.codingclub.tech` |
| Open Source | `apps/oss-portal` | https://cc-oss-portal.vercel.app | `oss.codingclub.tech` |

`apps/vertical-portal-template` is the starter a new vertical portal is copied from.

**Where things live (and where links go):**
- A **vertical's posts, tracks and home** live on that vertical's portal (`<portal>/posts/<slug>`, `<portal>/tracks/<slug>`). The main site's old `/blog/<vertical>/...` and `/verticals/<slug>` addresses redirect there.
- **Club posts** (announcements) and club pages (people, club events, roadmap, about, join) live on the main site (`/blog/club/<slug>`).
- Every post link is built with one helper, `postUrl(vertical, slug)` from `@coding-club/scrapbook-ui/portals`. A CI test fails on a link built by hand.

---

## How content gets published

```
Writer in CMS Studio ──► pull request on a draft/ or section/ branch ──► CI checks
        ▲                                                                   │
        │                                     green + the right approval ◄──┘
   live in minutes ◄── changed sites redeploy ◄── merged into main by CMS Studio
```

- **Articles and learning tracks** are written in **Write** and **Tracks**, and approved in **Reviews**. Who must approve depends on the author's role (CLAUDE.md §2).
- **Sections** (events, projects, Hall of Fame, resources, leaderboard, roadmap, People and more) are edited in **Sections** and published there. Each vertical switches its sections on and off; the **Club** (main site) does the same in `content/club/sections.json`. Details: CLAUDE.md §4.
- Drafts are kept in the browser (IndexedDB) until submitted, so a crash or power cut loses nothing.

**Who can do what** (full table in CLAUDE.md §2 and §4):

| Role | Can |
|---|---|
| Superadmin | Everything, everywhere |
| Vertical Head | Run their vertical: publish, review, sections, appoint Deputies and Members, grant section access |
| Deputy / Member | Write; Deputies review Member articles; edit the sections a Head granted them |
| PR Head | Edit every entry on the People page |
| Office Bearer | Edit and switch on/off every Club section (not People) |

Roles live in [`content/club/roles.json`](content/club/roles.json) and are managed in CMS Studio → **Team & roles**.

---

## Development

Requires Node 24 and pnpm (enforced).

```bash
pnpm install              # install everything
pnpm dev:portal           # main site on http://localhost:3000
pnpm dev:cms              # CMS Studio on http://localhost:3001
pnpm --filter <app> dev   # any portal, e.g. pnpm --filter cp-portal dev
```

Checks to run before pushing (CI runs all of them):

```bash
pnpm run test:content                     # content schema, slugs, roles, portals, sections
node --test scripts/__tests__/*.test.mjs  # CI rules, links, deploy rules, commit policy
pnpm --filter cms-studio test             # CMS unit and multi-user integration tests
pnpm --filter @coding-club/scrapbook-ui test
pnpm --filter <app> build                 # build one app at a time on Windows
```

**Commits** use `<tag>: <short message>` (feat, fix, chore, docs, refactor, style, test, security, draft), checked by a commit hook and in CI. No AI attribution.

---

## CI/CD

- **Checks** (`.github/workflows/content-ci.yml`): commit policy, content validation, script tests, CMS and shared UI tests, and a build of every app. The Next.js build cache is restored between runs.
- **Deploys** run from GitHub Actions with the Vercel CLI after the checks pass on `main`. Each app deploys only when its own files changed since its last successful deploy (`scripts/lib/affected-apps.mjs`). Docs, CI files, scripts and test-only changes deploy nothing; the live leaderboards never need a deploy.
- **`main` is protected:** changes arrive through pull requests, and any change to code (everything outside `content/`) needs the repository owner's approval. Content changes are published through CMS Studio.

---

## Repository map

| Path | What |
|---|---|
| `apps/` | The main site, the 8 portals, CMS Studio, the portal template |
| `packages/content-schema` | One shared schema for posts, tracks, sections and roles (used by CI, the sites and the CMS) |
| `packages/content-render` | Loads content from disk and renders Markdown, tracks and comments |
| `packages/scrapbook-ui` | The shared site design: portal home, sections, blogs, navigation, link helpers |
| `content/` | All content: `club/` (announcements, people, roles, portals, club sections) and `verticals/<slug>/` |
| `scripts/` | Content validation, deploy rules, commit policy and their tests |
| `docs/` | Design notes and test reports |
